// One reading, any engine. Picks the path in the contract's fallback order
// (contracts/ws-protocol.md "Client fallbacks"): live WebSocket → upload → Web Speech → demo.
// No React here, so the order and handoffs are unit-testable with fakes.
import { tokenise } from "@/lib/scoring";
import { asrReady, mergeWords, pcm16ToFloat32, transcribe } from "@/lib/browserAI";
import type { AssessResult, Child, Passage } from "@contracts/types";
import { MicCapture, isPcmCaptureSupported } from "@/lib/audio/capture";
import { encodeWav } from "@/lib/audio/wav";
import type { AppMode, Connection } from "@/lib/mode";
import { isRecordingSupported, MAX_RECORD_MS, Recorder, SilenceDetector, SILENCE_STOP_MS } from "@/lib/recorder";
import type { AssessInput, Backend } from "@/lib/service";
import type { SessionOutcome } from "@/lib/sessions";
import { BrowserListener, isWebSpeechSupported, type ListenError, type ListenResult } from "@/lib/webspeech";
import { expectedKeys, heardKeys, type HighlightAction } from "./highlight";
import { LiveSocket, LiveSocketError, type WsCtor } from "./socket";

/** v4 "browser": offline with the in-browser Whisper ready (private; replaces Web Speech). */
export type Strategy = "ws" | "upload" | "webspeech" | "browser" | "demo";

export interface StrategyEnv {
  demo: boolean;
  mode: AppMode;
  connection?: Connection;
  wsSupported: boolean;
  pcmSupported: boolean;
  recorderSupported: boolean;
  webSpeechSupported: boolean;
  /** v4: the in-browser Whisper model is loaded */
  browserAsr?: boolean;
}

/** Pure: which engine to start with. "unsupported" → ask the parent to open the app in Chrome. */
export function chooseStrategy(env: StrategyEnv): Strategy | "unsupported" {
  if (env.demo || env.mode === "demo" || env.connection === "demo") return "demo";
  const offline = env.mode === "browser" || env.connection === "offline";
  if (offline) {
    if (env.browserAsr && env.pcmSupported) return "browser"; // private, on-device
    return env.webSpeechSupported ? "webspeech" : "unsupported";
  }
  if (env.wsSupported && env.pcmSupported) return "ws";
  if (env.pcmSupported || env.recorderSupported) return "upload";
  return env.webSpeechSupported ? "webspeech" : "unsupported";
}

export function browserEnv(): Pick<StrategyEnv, "wsSupported" | "pcmSupported" | "recorderSupported" | "webSpeechSupported" | "browserAsr"> {
  return {
    wsSupported: typeof WebSocket !== "undefined",
    pcmSupported: isPcmCaptureSupported(),
    recorderSupported: isRecordingSupported(),
    webSpeechSupported: isWebSpeechSupported(),
    browserAsr: asrReady(),
  };
}

/** Extra fields the server `assess` uses (idempotent retries, linking to the live session). */
export interface AssessExtras {
  clientAttemptId?: string;
  liveSessionId?: string;
}

export type ReadingError =
  | { kind: "mic"; reason: "denied" | "unsupported" }
  | { kind: "server"; code: string; message_hi: string; message_en: string }
  | { kind: "listen"; error: ListenError }
  | { kind: "unsupported" };

/** Minimal interfaces of the engines (fakes in tests). */
export interface CaptureLike {
  gate: boolean;
  onFrame: ((f: ArrayBuffer) => void) | null;
  onLevel: ((level: number, rms: number) => void) | null;
  start(): Promise<void>;
  stop(): void;
}
export interface RecorderLike {
  onLevel: ((level: number) => void) | null;
  onAutoStop: ((r: "user" | "silence" | "max") => void) | null;
  start(): Promise<void>;
  stop(): Promise<{ blob: Blob }>;
  cancel(): void;
}
export interface ListenerLike {
  onInterim: ((text: string) => void) | null;
  onError: ((e: ListenError) => void) | null;
  onAutoStop: (() => void) | null;
  onActivity: ((active: boolean) => void) | null;
  start(lang?: string): void;
  stop(): Promise<ListenResult>;
  abort(): void;
}

export interface DemoStep {
  atMs: number;
  index: number;
  status: "correct" | "wrong";
}

export interface ReadingOptions {
  child: Child;
  passage: Passage;
  strategy: Strategy;
  backend: Backend;
  sessionId: string;
  clientAttemptId: string;
  /** demo engine: route id + the scripted highlighting */
  demoScript?: DemoStep[];
  demoDurationMs?: number;
  // injectable engines (tests)
  WebSocketImpl?: WsCtor;
  wsUrl?: string;
  makeCapture?: () => CaptureLike;
  makeRecorder?: () => RecorderLike;
  makeListener?: () => ListenerLike;
  now?: () => number;
}

export interface ReadingEvents {
  highlight?: (a: HighlightAction) => void;
  level?: (level: number) => void;
  /** the engine stopped on its own (server silence / max, local silence) → go to checking */
  autoStop?: () => void;
  /** the engine in use changed (e.g. ws → upload after a drop) */
  strategy?: (s: Strategy) => void;
  /** non-fatal problem worth telling the parent (spoken) */
  notice?: (e: ReadingError) => void;
}

function demoRouteId(): string {
  return "demo-1";
}

export class LiveReading {
  readonly opts: ReadingOptions;
  strategy: Strategy;
  on: ReadingEvents = {};
  private socket: LiveSocket | null = null;
  private capture: CaptureLike | null = null;
  private recorder: RecorderLike | null = null;
  private listener: ListenerLike | null = null;
  /** local copy of every frame (upload fallback if the socket drops); memory only, cleared at the end */
  private frames: ArrayBuffer[] = [];
  private silence = new SilenceDetector(SILENCE_STOP_MS, MAX_RECORD_MS, 0.02);
  private timers: ReturnType<typeof setTimeout>[] = [];
  private begun = false;
  private finished = false;
  private expected: string[];
  private now: () => number;

  constructor(opts: ReadingOptions) {
    this.opts = opts;
    this.strategy = opts.strategy;
    this.expected = expectedKeys(opts.passage.text);
    this.now = opts.now ?? (() => performance.now());
  }

  /**
   * Ask for the mic and (ws) open the socket, in parallel. Resolves when reading can begin.
   * Rejects with a ReadingError when it can't (mic denied, BUSY / asr_loading).
   */
  async prepare(): Promise<void> {
    const s = this.strategy;
    if (s === "demo" || s === "webspeech") return;
    if (s === "upload" && !isPcmCaptureSupportedFor(this.opts)) {
      this.recorder = (this.opts.makeRecorder ?? (() => new Recorder()))();
      return; // MediaRecorder asks for the mic in begin()
    }
    const capture = (this.opts.makeCapture ?? (() => new MicCapture()))();
    capture.onFrame = (f) => this.onFrame(f);
    capture.onLevel = (level, r) => this.onLevel(level, r);
    this.capture = capture;
    const mic = capture.start().catch((e: unknown) => {
      const name = (e as { name?: string })?.name;
      throw { kind: "mic", reason: name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unsupported" } as ReadingError;
    });
    if (s !== "ws") {
      await mic;
      return;
    }
    const socket = new LiveSocket({
      childId: this.opts.child.id,
      passageId: this.opts.passage.id,
      sessionId: this.opts.sessionId,
      clientAttemptId: this.opts.clientAttemptId,
      WebSocketImpl: this.opts.WebSocketImpl,
      url: this.opts.wsUrl,
    });
    socket.on = {
      // Once the in-browser model is highlighting (faster, on-device), server partials are ignored.
      partial: (m) => !this.browserLive && this.on.highlight?.({ type: "partial", words: m.words, current_index: m.current_index }),
      stopping: () => this.autoStop(),
      lost: () => this.switchToUpload(),
    };
    this.socket = socket;
    const ws = socket.connect().then(
      () => "ok" as const,
      (e: LiveSocketError) => e,
    );
    const [micResult, wsResult] = await Promise.allSettled([mic, ws]);
    if (micResult.status === "rejected") {
      socket.cancel();
      this.socket = null;
      this.release();
      throw micResult.reason;
    }
    const w = wsResult.status === "fulfilled" ? wsResult.value : new LiveSocketError("connect_failed");
    if (w !== "ok") {
      this.socket = null;
      if (!w.fallback) {
        this.release();
        throw { kind: "server", code: w.code, message_hi: w.message_hi, message_en: w.message_en } as ReadingError;
      }
      this.switchToUpload();
    }
  }

  /** After the countdown (the page has already silenced TTS): start sending / listening. */
  async begin(): Promise<void> {
    this.begun = true;
    switch (this.strategy) {
      case "demo":
        return this.beginDemo();
      case "webspeech":
        return this.beginWebSpeech();
      default:
        if (this.recorder) {
          this.recorder.onLevel = (l) => this.on.level?.(l);
          this.recorder.onAutoStop = () => this.autoStop();
          try {
            await this.recorder.start();
          } catch (e) {
            const name = (e as { name?: string })?.name;
            this.recorder = null;
            throw { kind: "mic", reason: name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unsupported" } as ReadingError;
          }
          return;
        }
        if (this.capture) this.capture.gate = true;
        this.startBrowserLive();
    }
  }

  /** v4 hybrid: every 2 s transcribe the last ~8 s on this device and drive the highlighting. */
  private browserHeard: string[] = [];
  private browserLive = false;
  private browserBusy = false;
  private startBrowserLive() {
    if (!asrReady()) return;
    const lang = this.opts.passage.language === "en" ? "en" : "hi";
    const tick = async () => {
      if (this.finished) return;
      if (!this.browserBusy && this.frames.length) {
        this.browserBusy = true;
        try {
          const text = await transcribe(pcm16ToFloat32(this.frames.slice(-32)), lang, 20_000);
          if (!this.finished) {
            this.browserHeard = mergeWords(this.browserHeard, heardKeys(text));
            this.browserLive = true;
            this.on.highlight?.({ type: "heard", expected: this.expected, heard: this.browserHeard });
          }
        } catch {
          /* live highlighting is best-effort; the final score never depends on it */
        } finally {
          this.browserBusy = false;
        }
      }
      if (!this.finished) this.timers.push(setTimeout(() => void tick(), 2000));
    };
    this.timers.push(setTimeout(() => void tick(), 2000));
  }

  private beginDemo() {
    for (const step of this.opts.demoScript ?? []) {
      this.timers.push(setTimeout(() => this.on.highlight?.({ type: "mark", index: step.index, status: step.status }), step.atMs));
    }
    this.timers.push(setTimeout(() => this.autoStop(), this.opts.demoDurationMs ?? 5000));
  }

  private beginWebSpeech() {
    const l = (this.opts.makeListener ?? (() => new BrowserListener()))();
    l.onInterim = (text) => this.on.highlight?.({ type: "heard", expected: this.expected, heard: heardKeys(text) });
    l.onActivity = (a) => this.on.level?.(a ? 0.7 : 0.1);
    l.onAutoStop = () => this.autoStop();
    l.onError = (err) => this.on.notice?.({ kind: "listen", error: err });
    this.listener = l;
    l.start(this.opts.passage.language === "en" ? "en-IN" : "hi-IN");
  }

  private onFrame(f: ArrayBuffer) {
    if (this.finished) return;
    this.frames.push(f);
    this.socket?.sendFrame(f);
  }

  private onLevel(level: number, r: number) {
    this.on.level?.(level);
    // The server auto-stops the live path; locally we only need it for the upload path.
    if (this.begun && !this.finished && (this.strategy === "upload" || this.strategy === "browser") && this.silence.push(r, this.now()))
      this.autoStop();
  }

  private switchToUpload() {
    if (this.strategy === "upload") return;
    this.socket = null;
    this.strategy = "upload";
    this.on.strategy?.("upload");
  }

  private autoStop() {
    if (this.finished) return;
    this.on.autoStop?.();
  }

  /** "रुकें" (or an auto stop): returns the outcome promise for the checking screen. */
  stop(): { promise: Promise<SessionOutcome>; retry?: () => Promise<SessionOutcome> } {
    if (this.finished) return { promise: Promise.reject(new Error("already_stopped")) };
    // Stop the mic first: it flushes the last partial frame to the socket and the local copy.
    if (this.strategy === "ws" || this.strategy === "upload" || this.strategy === "browser") this.capture?.stop();
    this.finished = true;
    this.clearTimers();
    switch (this.strategy) {
      case "demo":
        return { promise: this.assessVia({}).then((result) => ({ routeId: demoRouteId(), result })) };
      case "webspeech": {
        const l = this.listener;
        this.listener = null;
        const promise = (l ? l.stop() : Promise.resolve(undefined)).then((listen) =>
          this.assessVia({ listen }).then((result) => ({ routeId: `local-${result.attempt_id}`, result })),
        );
        return { promise };
      }
      case "browser": {
        // Private offline check: transcribe the whole reading on this device, then score locally.
        const frames = this.frames;
        this.frames = [];
        const lang = this.opts.passage.language === "en" ? "en" : "hi";
        const durationSec = frames.reduce((n, f) => n + f.byteLength / 2, 0) / 16000;
        const promise = transcribe(pcm16ToFloat32(frames), lang, 180_000)
          .then((text) => {
            const toks = tokenise(text);
            const step = durationSec / Math.max(1, toks.length);
            const words = toks.map((word, i) => ({ word, start: i * step, end: (i + 1) * step, prob: null }));
            return this.assessVia({ listen: { words, durationSec, transcript: text } });
          })
          .then((result) => ({ routeId: `local-${result.attempt_id}`, result }));
        return { promise };
      }
      case "ws":
        if (this.socket) {
          const socket = this.socket;
          const promise = socket
            .stop()
            .then((result) => {
              this.frames = [];
              return { routeId: String(result.attempt_id), result };
            })
            .catch((e: unknown) => {
              // Dropped during the final pass → upload what we captured (same client_attempt_id: idempotent).
              if (e instanceof LiveSocketError && e.fallback && this.frames.length) return this.upload();
              this.frames = [];
              throw e;
            });
          return { promise, retry: () => this.upload() };
        }
        return this.stopUpload();
      case "upload":
        return this.stopUpload();
    }
  }

  private stopUpload(): { promise: Promise<SessionOutcome>; retry: () => Promise<SessionOutcome> } {
    if (this.recorder) {
      const rec = this.recorder;
      this.recorder = null;
      let blob: Blob | null = null;
      const send = async () => {
        if (!blob) blob = (await rec.stop()).blob;
        const result = await this.assessVia({ audio: blob });
        blob = null; // privacy: drop the audio once the server has it
        return { routeId: String(result.attempt_id), result };
      };
      return { promise: send(), retry: send };
    }
    return { promise: this.upload(), retry: () => this.upload() };
  }

  private async upload(): Promise<SessionOutcome> {
    const blob = encodeWav(this.frames);
    const result = await this.assessVia({ audio: blob });
    this.frames = []; // privacy: audio only lives until the server has it
    return { routeId: String(result.attempt_id), result };
  }

  private assessVia(part: Pick<AssessInput, "audio" | "listen">): Promise<AssessResult> {
    const input: AssessInput & AssessExtras = {
      child: this.opts.child,
      passage: this.opts.passage,
      ...part,
      clientAttemptId: this.opts.clientAttemptId,
      liveSessionId: this.strategy === "upload" ? this.opts.sessionId : undefined,
    };
    return this.opts.backend.assess(input);
  }

  /** Parent confirmed leaving (or the screen unmounted before stop): discard everything. */
  cancel(): void {
    if (this.finished) return;
    this.finished = true;
    this.clearTimers();
    this.socket?.cancel();
    this.socket = null;
    this.listener?.abort();
    this.listener = null;
    this.recorder?.cancel();
    this.recorder = null;
    this.release();
  }

  private release() {
    this.capture?.stop();
    this.capture = null;
    this.frames = [];
  }

  private clearTimers() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }

  /** test/debug: frames held locally right now */
  get bufferedFrames(): number {
    return this.frames.length;
  }
}

function isPcmCaptureSupportedFor(opts: ReadingOptions): boolean {
  return opts.makeCapture !== undefined || (opts.makeRecorder === undefined && isPcmCaptureSupported());
}
