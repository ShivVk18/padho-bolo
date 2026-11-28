// FALLBACK ASR: browser Web Speech API (hi-IN). Used when the backend is unreachable.
// Produces RecognisedWord[] (prob: null) + a duration override for the client scorer.
import type { RecognisedWord } from "@contracts/types";

interface SRAlternative {
  transcript: string;
  confidence: number;
}
interface SRResult {
  readonly isFinal: boolean;
  readonly length: number;
  [i: number]: SRAlternative;
}
interface SRResultEvent {
  resultIndex: number;
  results: { length: number; [i: number]: SRResult };
}
interface SRErrorEvent {
  error: string;
}
export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SRResultEvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SRCtor = new () => SpeechRecognitionLike;

export function getRecognitionCtor(): SRCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isWebSpeechSupported(): boolean {
  return getRecognitionCtor() !== null;
}

/** Normalised error kinds the UI knows how to explain (spoken + visual). */
export type ListenError = "no-speech" | "not-allowed" | "network" | "unsupported" | "other";

export function classifyError(code: string): ListenError {
  if (code === "no-speech") return "no-speech";
  if (code === "not-allowed" || code === "service-not-allowed" || code === "audio-capture") return "not-allowed";
  if (code === "network") return "network";
  return "other";
}

export interface ListenResult {
  words: RecognisedWord[];
  /** seconds from first recognition result to last final result */
  durationSec: number;
  transcript: string;
}

export const LISTEN_SILENCE_MS = 5000;
export const LISTEN_MAX_MS = 90000;

/** Wraps SpeechRecognition with auto-restart, accumulation and timing. */
export class BrowserListener {
  private rec: SpeechRecognitionLike | null = null;
  private active = false;
  private finals: { text: string; at: number }[] = [];
  private firstResultAt: number | null = null;
  private lastFinalAt: number | null = null;
  private lastActivityAt = 0;
  private startedAt = 0;
  private watchdog: ReturnType<typeof setInterval> | undefined;
  private resolveStop: ((r: ListenResult) => void) | null = null;
  private done: Promise<ListenResult> | null = null;
  private fatal = false;

  onInterim: ((text: string) => void) | null = null;
  onError: ((e: ListenError) => void) | null = null;
  onAutoStop: (() => void) | null = null;
  /** true while sound is being recognised — drives the wave animation */
  onActivity: ((active: boolean) => void) | null = null;

  private ctor: SRCtor | null;
  private now: () => number;

  constructor(ctor: SRCtor | null = getRecognitionCtor(), now: () => number = () => performance.now()) {
    this.ctor = ctor;
    this.now = now;
  }

  get listening(): boolean {
    return this.active;
  }

  start(lang = "hi-IN"): void {
    if (!this.ctor) {
      this.onError?.("unsupported");
      throw new Error("unsupported");
    }
    this.finals = [];
    this.firstResultAt = null;
    this.lastFinalAt = null;
    this.fatal = false;
    this.active = true;
    this.startedAt = this.now();
    this.lastActivityAt = this.startedAt;
    this.done = new Promise((res) => (this.resolveStop = res));

    const rec = new this.ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => this.handleResult(e);
    rec.onerror = (e) => {
      const kind = classifyError(e.error);
      if (kind === "not-allowed" || kind === "network") this.fatal = true;
      if (e.error !== "aborted") this.onError?.(kind);
    };
    rec.onend = () => {
      // Chrome ends continuous sessions after pauses — restart while still reading.
      if (this.active && !this.fatal) {
        try {
          rec.start();
          return;
        } catch {
          /* fall through and finish */
        }
      }
      this.finish();
    };
    this.rec = rec;
    rec.start();

    this.watchdog = setInterval(() => {
      const t = this.now();
      const quietFor = t - this.lastActivityAt;
      if (t - this.startedAt >= LISTEN_MAX_MS || (this.firstResultAt !== null && quietFor >= LISTEN_SILENCE_MS)) {
        this.onAutoStop?.();
        void this.stop();
      } else if (quietFor > 1200) {
        this.onActivity?.(false);
      }
    }, 250);
  }

  private handleResult(e: SRResultEvent) {
    const t = this.now();
    if (this.firstResultAt === null) this.firstResultAt = t;
    this.lastActivityAt = t;
    this.onActivity?.(true);
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      const text = r[0]?.transcript ?? "";
      if (r.isFinal) {
        if (text.trim()) this.finals.push({ text: text.trim(), at: t });
        this.lastFinalAt = t;
      } else {
        interim += text;
      }
    }
    this.onInterim?.([...this.finals.map((f) => f.text), interim].join(" ").trim());
  }

  /** Stops listening and resolves with everything recognised so far. */
  stop(): Promise<ListenResult> {
    if (!this.done) return Promise.resolve(buildResult([], null, null));
    if (this.active) {
      this.active = false;
      try {
        this.rec?.stop();
      } catch {
        this.finish();
      }
      // Some browsers never fire onend after stop(); don't hang.
      setTimeout(() => this.finish(), 1500);
    }
    return this.done;
  }

  abort(): void {
    this.active = false;
    try {
      this.rec?.abort();
    } catch {
      /* ignore */
    }
    this.finish();
  }

  private finish() {
    this.active = false;
    clearInterval(this.watchdog);
    this.onActivity?.(false);
    if (!this.resolveStop) return;
    const r = buildResult(this.finals, this.firstResultAt, this.lastFinalAt);
    const res = this.resolveStop;
    this.resolveStop = null;
    res(r);
  }
}

/**
 * Turns accumulated final transcripts into RecognisedWord[]. Exact word times are
 * unknown, so each chunk's words span [previous final, this final] relative to the
 * first result; the scorer uses the duration override for CWPM.
 */
export function buildResult(
  finals: { text: string; at: number }[],
  firstResultAt: number | null,
  lastFinalAt: number | null,
): ListenResult {
  const words: RecognisedWord[] = [];
  const t0 = firstResultAt ?? 0;
  let prev = 0;
  for (const f of finals) {
    const end = Math.max(prev, (f.at - t0) / 1000);
    for (const w of f.text.split(/\s+/).filter(Boolean)) {
      words.push({ word: w, start: prev, end, prob: null });
    }
    prev = end;
  }
  const durationSec =
    firstResultAt !== null && lastFinalAt !== null ? Math.max(0, (lastFinalAt - firstResultAt) / 1000) : 0;
  return { words, durationSec, transcript: words.map((w) => w.word).join(" ") };
}
