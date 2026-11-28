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
    const hindi = voices.filter((v) => norm(v.lang).startsWith("hi"));
    return (
      hindi.find((v) => /google/i.test(v.name) && /(हिन्दी|hindi)/i.test(v.name)) ??
      hindi.find((v) => /google/i.test(v.name)) ??
      hindi.find((v) => norm(v.lang) === "hi-in") ??
      hindi[0] ??
      null
    );
  }
  const en = voices.filter((v) => norm(v.lang).startsWith("en"));
  return en.find((v) => norm(v.lang) === "en-in") ?? en.find((v) => /google/i.test(v.name)) ?? en[0] ?? null;
}

export class Speaker {
  rate = 0.9;
  lang: SpeechLang = "hi";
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
    if (!text.trim() || !synth()) return Promise.resolve();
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
