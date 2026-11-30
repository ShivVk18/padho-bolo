// Text-to-speech with our own queue, so that speak() always replaces what is playing and every call
// returns a promise. Voice: the open-weight the TTS service model on our server (/api/tts — the same female voice
// on every device); fallback: the browser's speechSynthesis, female voices only, kept stable per language.

export type SpeechLang = "hi" | "en";

interface QueueItem {
  text: string;
  lang: SpeechLang;
  resolve: () => void;
}

function synth(): SpeechSynthesis | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  return window.speechSynthesis;
}

const BCP47: Record<SpeechLang, string> = { hi: "hi-IN", en: "en-IN" };

const MALE = /\b(rishi|hemant|madhur|ravi|prabhat|daniel|alex|fred|david|mark|james|thomas|aaron|arthur|gordon|oliver|male|man)\b/i;
const FEMALE = /\b(female|woman|lekha|kalpana|swara|neerja|veena|heera|samantha|karen|moira|tessa|fiona|victoria|susan|zira|hazel|serena|kate|catherine|aditi)\b/i;

/**
 * Picks the voice for a language (pure, exported for tests). Always a FEMALE voice when the device has one,
 * so Hindi and English never switch between a woman's and a man's voice; known male voices are never chosen
 * while any other voice exists.
 */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: SpeechLang): SpeechSynthesisVoice | null {
  const norm = (l: string) => l.replace("_", "-").toLowerCase();
  const inLang = voices.filter((v) => norm(v.lang).startsWith(lang));
  const notMale = inLang.filter((v) => !MALE.test(v.name));
  const female = notMale.filter((v) => FEMALE.test(v.name));
  // Google's Chrome voices are female for हिन्दी and "UK English Female"; "Google US English" is female too.
  const google = notMale.filter((v) => /google/i.test(v.name));
  if (lang === "hi") {
    return (
      google.find((v) => /(हिन्दी|hindi)/i.test(v.name)) ??
      female[0] ??
      google[0] ??
      notMale.find((v) => norm(v.lang) === "hi-in") ??
      notMale[0] ??
      inLang[0] ??
      null
    );
  }
  return (
    female.find((v) => norm(v.lang) === "en-in") ??
    google.find((v) => /female/i.test(v.name)) ??
    female[0] ??
    google.find((v) => /us english/i.test(v.name)) ??
    notMale.find((v) => norm(v.lang) === "en-in") ??
    notMale[0] ??
    inLang[0] ??
    null
  );
}

/**
 * The Indian female voice the app prefers for BOTH languages (pure, exported for tests): Chrome's / Android's
 * "Google हिन्दी" (or another female hi-IN voice) — and for English an Indian-English female voice if there
 * is one, else that same Hindi voice, which reads English with an Indian accent. null → no such voice here.
 */
export function pickIndianVoice(voices: SpeechSynthesisVoice[], lang: SpeechLang): SpeechSynthesisVoice | null {
  const norm = (l: string) => l.replace("_", "-").toLowerCase();
  const notMale = voices.filter((v) => !MALE.test(v.name));
  const hiVoices = notMale.filter((v) => norm(v.lang).startsWith("hi"));
  const hindi =
    hiVoices.find((v) => /google/i.test(v.name)) ??
    hiVoices.find((v) => FEMALE.test(v.name)) ??
    hiVoices[0] ??
    null;
  if (lang === "hi") return hindi;
  const enIn = notMale.filter((v) => norm(v.lang) === "en-in");
  return enIn.find((v) => FEMALE.test(v.name) || /google/i.test(v.name)) ?? hindi;
}

/** The TTS service (backend/: Piper) via /api/tts. */
export interface ServerVoice {
  /** URL that returns audio/wav for `text` in `lang` at `speed` (1 = natural) */
  url: (text: string, lang: SpeechLang, speed: number) => string;
}

/** Default: this app's own /api/tts route. */
export const SERVER_VOICE: ServerVoice = {
  url: (text, lang, speed) => `/api/tts?lang=${lang}&speed=${speed.toFixed(2)}&text=${encodeURIComponent(text)}`,
};

/** The app's 0.9 default rate = the model's natural speed. */
const speedOf = (rate: number) => Math.max(0.6, Math.min(1.5, rate / 0.9));

/**
 * Splits text into sentence-sized pieces for the TTS service (exported for tests). Very short sentences are
 * joined with the next one; pieces stay under `max` characters. When `firstMax` is set, the very
 * first piece is kept short (never merged with a second sentence) so audio starts playing sooner.
 */
export function splitForSpeech(text: string, max = 160, firstMax?: number): string[] {
  const sentences = text.replace(/\s+/g, " ").trim().match(/[^।.!?]+[।.!?]*["'”’)]*\s*/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  const push = (piece: string) => {
    let rest = piece;
    const limit = out.length === 0 && firstMax ? firstMax : max;
    while (rest.length > limit) {
      const cap = out.length === 0 && firstMax ? firstMax : max;
      const minCut = Math.min(40, Math.floor(cap / 2));
      const cut =
        rest.lastIndexOf(",", cap) > minCut
          ? rest.lastIndexOf(",", cap) + 1
          : rest.lastIndexOf(" ", cap) > minCut
            ? rest.lastIndexOf(" ", cap)
            : cap;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) out.push(rest);
  };
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if (firstMax && out.length === 0 && !cur) {
      push(sentence);
      continue;
    }
    if (cur && (cur.length >= 40 || cur.length + sentence.length + 1 > max)) {
      push(cur);
      cur = "";
    }
    cur = cur ? `${cur} ${sentence}` : sentence;
  }
  if (cur) push(cur);
  return out.length ? out : [text];
}

export class Speaker {
  rate = 0.9;
  lang: SpeechLang = "hi";
  /** when set, spoken messages use the server's voice (the TTS service); the browser voice is the fallback */
  server: ServerVoice | null = null;
  /** the server voice has answered once (model loaded) */
  private warm = false;
  /** a message the browser refused to play before the first tap (autoplay rule); replayed on that tap */
  private blocked: { text: string; lang: SpeechLang } | null = null;
  private gestureHooked = false;
  /** browser voice chosen per language for this session (never flips between voices) */
  private chosen = new Map<SpeechLang, SpeechSynthesisVoice>();
  private audio: HTMLAudioElement | null = null;
  private clips = new Map<string, Promise<string>>(); // text → object URL (small, per session)
  private queue: QueueItem[] = [];
  private current: QueueItem | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  private voicesReady: Promise<void> | null = null;
  private safety: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<(speaking: boolean) => void>();

  get supported(): boolean {
    return synth() !== null;
  }

  get speaking(): boolean {
    return this.current !== null;
  }

  /** Waits for `voiceschanged` (Chrome loads voices asynchronously), max `timeoutMs`. */
  loadVoices(timeoutMs = 1500): Promise<void> {
    if (this.voicesReady) return this.voicesReady;
    const s = synth();
    if (!s) return (this.voicesReady = Promise.resolve());
    this.voicesReady = new Promise<void>((resolve) => {
      const now = s.getVoices();
      if (now.length) {
        this.voices = now;
        resolve();
        return;
      }
      const done = () => {
        this.voices = s.getVoices();
        s.removeEventListener?.("voiceschanged", done);
        clearTimeout(t);
        resolve();
      };
      const t = setTimeout(done, timeoutMs);
      s.addEventListener?.("voiceschanged", done);
    });
    // Voices can still arrive later; keep the list fresh.
    s.addEventListener?.("voiceschanged", () => {
      this.voices = s.getVoices();
    });
    return this.voicesReady;
  }

  async hasHindiVoice(): Promise<boolean> {
    await this.loadVoices();
    const fresh = synth()?.getVoices();
    if (fresh?.length) this.voices = fresh;
    return pickVoice(this.voices, "hi") !== null;
  }

  onSpeakingChange(cb: (speaking: boolean) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Cancels anything playing or queued, then speaks `text`. */
  speak(text: string, lang: SpeechLang = this.lang): Promise<void> {
    this.cancel();
    return this.enqueue(text, lang);
  }

  /** Appends `text` after whatever is already queued. */
  enqueue(text: string, lang: SpeechLang = this.lang): Promise<void> {
    if (!text.trim() || (!synth() && !this.server)) return Promise.resolve();
    return new Promise<void>((resolve) => {
      this.queue.push({ text, lang, resolve });
      if (!this.current) void this.next();
    });
  }

  /** Pre-synthesizes the first sentence of `text` into the clip cache so playback starts instantly. */
  prefetch(text: string, lang: SpeechLang = this.lang): void {
    const clean = text.trim();
    if (!clean || typeof Audio === "undefined") return;
    const first = splitForSpeech(clean, 160, 60)[0];
    if (!first) return;
    const speed = speedOf(this.rate);
    if (this.server) void this.clip(this.server, first, lang, speed).catch(() => {});
  }

  cancel(): void {
    this.blocked = null;
    const pending = [...this.queue];
    this.queue = [];
    const cur = this.current;
    this.current = null;
    clearTimeout(this.safety);
    synth()?.cancel();
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }
    cur?.resolve();
    pending.forEach((p) => p.resolve());
    if (cur) this.emit(false);
  }

  private emit(v: boolean) {
    this.listeners.forEach((l) => l(v));
  }

  private async next(): Promise<void> {
    const item = this.queue.shift();
    if (!item) {
      if (this.current === null) this.emit(false);
      return;
    }
    this.current = item;
    this.emit(true);
    // The TTS service (/api/tts → Piper: Indian female Hindi voice) first; the browser's voice if it fails.
    if (this.server && (await this.playServer(item, (t, l, sp) => this.clip(this.server!, t, l, sp)))) return;
    if (this.current !== item) return;
    await this.loadVoices();
    if (this.current !== item) return; // cancelled while loading voices
    const indian = pickIndianVoice(synth()?.getVoices().length ? synth()!.getVoices() : this.voices, item.lang);
    const s = synth();
    if (!s) return this.finish(item);
    if (!this.canPlaySound()) return this.holdUntilGesture(item);

    const u = new SpeechSynthesisUtterance(item.text);
    u.lang = BCP47[item.lang];
    u.rate = this.rate;
    let voice = this.chosen.get(item.lang) ?? null;
    if (!voice) {
      voice = indian ?? pickVoice(this.voices, item.lang);
      if (voice) this.chosen.set(item.lang, voice);
    }
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang; // e.g. English text read by the hi-IN voice
    }
    u.onend = () => this.finish(item);
    u.onerror = () => this.finish(item);
    // Chrome sometimes never fires onend; resolve after a generous estimate.
    const estimateMs = 4000 + (item.text.length * 140) / Math.max(this.rate, 0.3);
    clearTimeout(this.safety);
    this.safety = setTimeout(() => this.finish(item), estimateMs);
    s.speak(u);
  }

  /** Cache a generated clip URL (from local ONNX or server), evicting the oldest entry if needed. */
  private cachedClip(key: string, make: () => Promise<string>): Promise<string> {
    const hit = this.clips.get(key);
    if (hit) return hit;
    const p = make();
    p.catch(() => this.clips.delete(key));
    if (this.clips.size > 80) {
      const [k, old] = this.clips.entries().next().value as [string, Promise<string>];
      void old.then((u) => URL.revokeObjectURL(u), () => {});
      this.clips.delete(k);
    }
    this.clips.set(key, p);
    return p;
  }

  /** Fetch (or reuse) the server clip for one piece of text; resolves to an object URL. */
  private clip(server: ServerVoice, text: string, lang: SpeechLang, speed: number): Promise<string> {
    return this.cachedClip(`srv|${lang}|${speed.toFixed(2)}|${text}`, async () => {
      // The first clip may wait for the server to load the voice model; one sentence takes 1–3 s after that.
      const res = await fetch(server.url(text, lang, speed), { signal: AbortSignal.timeout(this.warm ? 30000 : 60000) });
      if (!res.ok) throw new Error(`tts ${res.status}`);
      this.warm = true;
      return URL.createObjectURL(await res.blob());
    });
  }

  /**
   * Play the TTS service sentence by sentence (in-browser ONNX or server): the first sentence starts promptly and
   * the next one is generated while the current one plays, so long texts never wait for the whole text.
   * false → fall back to the next voice (only if the very first sentence fails).
   */
  private async playServer(
    item: QueueItem,
    getClip: (text: string, lang: SpeechLang, speed: number) => Promise<string>,
  ): Promise<boolean> {
    if (typeof Audio === "undefined") return false;
    const speed = speedOf(this.rate);
    const parts = splitForSpeech(item.text, 160, 60);
    let started = false;
    try {
      const inflight = new Map<number, Promise<string>>();
      const ensure = (idx: number) => {
        if (idx < parts.length && !inflight.has(idx)) inflight.set(idx, getClip(parts[idx], item.lang, speed));
      };
      ensure(0);
      for (let i = 0; i < parts.length; i++) {
        ensure(i + 1);
        ensure(i + 2);
        const url = await inflight.get(i)!;
        if (this.current !== item) return true; // cancelled while loading
        if (!this.canPlaySound()) {
          this.holdUntilGesture(item);
          return true;
        }
        const a = new Audio(url);
        this.audio = a;
        await new Promise<void>((resolve, reject) => {
          a.onended = () => resolve();
          a.onerror = () => reject(new Error("audio_error"));
          a.play().then(() => (started = true), reject);
        });
        if (this.current !== item) return true;
      }
      this.audio = null;
      this.finish(item);
      return true;
    } catch (e) {
      this.audio = null;
      if (this.current !== item) return true;
      if ((e as { name?: string })?.name === "NotAllowedError") {
        this.holdUntilGesture(item); // autoplay rule: the browser voice would be blocked too
        return true;
      }
      if (started) {
        this.finish(item); // a later sentence failed: stop rather than switch to a different voice mid-way
        return true;
      }
      return false; // network / server error: use the browser voice instead
    }
  }

  /** Chrome allows sound only after the user has tapped the page at least once. */
  private canPlaySound(): boolean {
    const ua = typeof navigator !== "undefined" ? (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation : undefined;
    return ua ? ua.hasBeenActive : true;
  }

  /** Keep the message and speak it on the first tap / key press anywhere. */
  private holdUntilGesture(item: QueueItem) {
    this.blocked = { text: item.text, lang: item.lang };
    if (!this.gestureHooked && typeof window !== "undefined") {
      this.gestureHooked = true;
      const replay = () => {
        window.removeEventListener("pointerdown", replay, true);
        window.removeEventListener("keydown", replay, true);
        this.gestureHooked = false;
        const b = this.blocked;
        this.blocked = null;
        // a tap that starts its own speech wins (it arrives right after and replaces this)
        if (b && !this.current) void this.speak(b.text, b.lang);
      };
      window.addEventListener("pointerdown", replay, true);
      window.addEventListener("keydown", replay, true);
    }
    this.finish(item);
  }

  private finish(item: QueueItem) {
    if (this.current !== item) return;
    clearTimeout(this.safety);
    this.current = null;
    item.resolve();
    if (this.queue.length) void this.next();
    else this.emit(false);
  }
}

/** App-wide speaker instance. */
export const speaker = new Speaker();
