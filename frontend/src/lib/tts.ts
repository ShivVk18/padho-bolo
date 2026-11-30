// Text-to-speech via the browser's speechSynthesis, with our own queue so that
// speak() always replaces what is playing and every call returns a promise.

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

/** Picks the best voice for a language from a list (pure, exported for tests). */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: SpeechLang): SpeechSynthesisVoice | null {
  const norm = (l: string) => l.replace("_", "-").toLowerCase();
  if (lang === "hi") {
    // Prefer warm female voices (Google हिन्दी, Lekha, Kalpana, Swara); known male voices last.
    const hindi = voices
      .filter((v) => norm(v.lang).startsWith("hi"))
      .sort((a, b) => Number(/rishi|hemant|madhur|male/i.test(a.name)) - Number(/rishi|hemant|madhur|male/i.test(b.name)));
    return (
      hindi.find((v) => /google/i.test(v.name) && /(हिन्दी|hindi)/i.test(v.name)) ??
      hindi.find((v) => /lekha|kalpana|swara|female/i.test(v.name)) ??
      hindi.find((v) => /google/i.test(v.name)) ??
      hindi.find((v) => norm(v.lang) === "hi-in") ??
      hindi[0] ??
      null
    );
  }
  const en = voices.filter((v) => norm(v.lang).startsWith("en"));
  return en.find((v) => norm(v.lang) === "en-in") ?? en.find((v) => /google/i.test(v.name)) ?? en[0] ?? null;
}

/** v4: the server's voice (Piper female Hindi, or Sarvam Bulbul with a key). Set by the app when available. */
export interface ServerVoice {
  /** URL that returns audio/wav for `text` in `lang` */
  url: (text: string, lang: SpeechLang) => string;
}

export class Speaker {
  rate = 0.9;
  lang: SpeechLang = "hi";
  /** when set, spoken messages use the server's (better) voice; the browser voice is the fallback */
  server: ServerVoice | null = null;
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

    const u = new SpeechSynthesisUtterance(item.text);
    u.lang = BCP47[item.lang];
    u.rate = this.rate;
    const voice = pickVoice(this.voices, item.lang);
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
      const key = `${item.lang}|${item.text}`;
      let url = this.clips.get(key);
      if (!url) {
        const res = await fetch(server.url(item.text, item.lang));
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
      const a = new Audio(url);
      a.playbackRate = Math.max(0.6, Math.min(1.4, this.rate / 0.9)); // the app's 0.9 default = natural speed
      (a as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
      this.audio = a;
      a.onended = () => this.finish(item);
      a.onerror = () => this.finish(item);
      await a.play();
      return true;
    } catch {
      this.audio = null;
      return this.current !== item; // autoplay blocked / network: use the browser voice instead
    }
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
