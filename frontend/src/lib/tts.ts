// Text-to-speech with our own queue, so that speak() always replaces what is playing and every call
// returns a promise. Voice: the open-weight Kokoro model on our server (/api/tts — the same female voice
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

/** The server's voice: Kokoro (open-weight) via /api/tts. */
export interface ServerVoice {
  /** URL that returns audio/wav for `text` in `lang` at `speed` (1 = natural) */
  url: (text: string, lang: SpeechLang, speed: number) => string;
}

/** Default: this app's own /api/tts route. */
export const KOKORO_VOICE: ServerVoice = {
  url: (text, lang, speed) => `/api/tts?lang=${lang}&speed=${speed.toFixed(2)}&text=${encodeURIComponent(text)}`,
};

/** The app's 0.9 default rate = the model's natural speed. */
const speedOf = (rate: number) => Math.max(0.6, Math.min(1.5, rate / 0.9));

export class Speaker {
  rate = 0.9;
  lang: SpeechLang = "hi";
  /** when set, spoken messages use the server's voice (Kokoro); the browser voice is the fallback */
  server: ServerVoice | null = null;
  /** the server voice has answered once (model loaded) */
  private warm = false;
  /** a message the browser refused to play before the first tap (autoplay rule); replayed on that tap */
  private blocked: { text: string; lang: SpeechLang } | null = null;
  private gestureHooked = false;
  /** browser voice chosen per language for this session (never flips between voices) */
  private chosen = new Map<SpeechLang, SpeechSynthesisVoice>();
  private audio: HTMLAudioElement | null = null;
  private clips = new Map<string, string>(); // text → object URL (small, per session)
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
    if (this.server && (await this.playServer(item))) return;
    if (this.current !== item) return;
    await this.loadVoices();
    if (this.current !== item) return; // cancelled while loading voices
    const s = synth();
    if (!s) return this.finish(item);
    if (!this.canPlaySound()) return this.holdUntilGesture(item);

    const u = new SpeechSynthesisUtterance(item.text);
    u.lang = BCP47[item.lang];
    u.rate = this.rate;
    let voice = this.chosen.get(item.lang) ?? null;
    if (!voice) {
      voice = pickVoice(this.voices, item.lang);
      if (voice) this.chosen.set(item.lang, voice);
    }
    if (voice) u.voice = voice;
    u.onend = () => this.finish(item);
    u.onerror = () => this.finish(item);
    // Chrome sometimes never fires onend; resolve after a generous estimate.
    const estimateMs = 4000 + (item.text.length * 140) / Math.max(this.rate, 0.3);
    clearTimeout(this.safety);
    this.safety = setTimeout(() => this.finish(item), estimateMs);
    s.speak(u);
  }

  /** Play the server voice; false → fall back to the browser voice. */
  private async playServer(item: QueueItem): Promise<boolean> {
    const server = this.server;
    if (!server || typeof Audio === "undefined") return false;
    try {
      const speed = speedOf(this.rate);
      const key = `${item.lang}|${speed.toFixed(2)}|${item.text}`;
      let url = this.clips.get(key);
      if (!url) {
        // The first clip may wait for the server to load the voice model (~15 s); later clips take 1–3 s.
        const res = await fetch(server.url(item.text, item.lang, speed), { signal: AbortSignal.timeout(this.warm ? 20000 : 45000) });
        if (res.ok) this.warm = true;
        if (!res.ok) return false;
        url = URL.createObjectURL(await res.blob());
        if (this.clips.size > 60) {
          const [k, old] = this.clips.entries().next().value as [string, string];
          URL.revokeObjectURL(old);
          this.clips.delete(k);
        }
        this.clips.set(key, url);
      }
      if (this.current !== item) return true; // cancelled while loading
      if (!this.canPlaySound()) {
        this.holdUntilGesture(item);
        return true;
      }
      const a = new Audio(url);
      this.audio = a;
      a.onended = () => this.finish(item);
      a.onerror = () => this.finish(item);
      await a.play();
      return true;
    } catch (e) {
      this.audio = null;
      if (this.current !== item) return true;
      if ((e as { name?: string })?.name === "NotAllowedError") {
        this.holdUntilGesture(item); // autoplay rule: the browser voice would be blocked too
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
