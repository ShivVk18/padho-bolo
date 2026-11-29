// Test doubles for the live reading engines (imported by *.test.ts only).
import type { AssessResult, Child, Passage } from "@contracts/types";
import type { CaptureLike, ListenerLike } from "./reading";

export class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  static script: ((ws: FakeWebSocket) => void) | null = null;
  url: string;
  readyState = 0;
  binaryType = "blob";
  sent: (string | ArrayBuffer)[] = [];
  closedWith: number | undefined;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
    const script = FakeWebSocket.script;
    queueMicrotask(() => (script ? script(this) : this.open()));
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  send(d: string | ArrayBuffer) {
    this.sent.push(d);
  }
  close(code?: number) {
    this.closedWith = code;
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.onclose?.({ code: code ?? 1000 });
  }
  serverSend(msg: unknown) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  serverClose(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  fail() {
    this.onerror?.();
    this.serverClose(1006);
  }
  get json(): Record<string, unknown>[] {
    return this.sent.filter((x): x is string => typeof x === "string").map((x) => JSON.parse(x) as Record<string, unknown>);
  }
  get binary(): ArrayBuffer[] {
    return this.sent.filter((x): x is ArrayBuffer => typeof x !== "string");
  }
  static reset() {
    FakeWebSocket.instances = [];
    FakeWebSocket.script = null;
  }
  static last(): FakeWebSocket {
    return FakeWebSocket.instances[FakeWebSocket.instances.length - 1];
  }
}

export class FakeCapture implements CaptureLike {
  gate = false;
  onFrame: ((f: ArrayBuffer) => void) | null = null;
  onLevel: ((level: number, rms: number) => void) | null = null;
  started = false;
  stopped = false;
  error: unknown = null;
  async start() {
    if (this.error) throw this.error;
    this.started = true;
  }
  stop() {
    if (this.gate) this.onFrame?.(new ArrayBuffer(100)); // flush
    this.gate = false;
    this.stopped = true;
  }
  /** emit n frames of 250 ms (only while gated on, like MicCapture) */
  emit(n: number, rms = 0.2) {
    for (let i = 0; i < n; i++) {
      this.onLevel?.(rms * 8, rms);
      if (this.gate) this.onFrame?.(new ArrayBuffer(8000));
    }
  }
}

export class FakeListener implements ListenerLike {
  onInterim: ((text: string) => void) | null = null;
  onError: ((e: import("@/lib/webspeech").ListenError) => void) | null = null;
  onAutoStop: (() => void) | null = null;
  onActivity: ((active: boolean) => void) | null = null;
  lang = "";
  aborted = false;
  start(lang?: string) {
    this.lang = lang ?? "";
  }
  async stop() {
    return { words: [{ word: "राम", start: 0, end: 1, prob: null }], durationSec: 5, transcript: "राम" };
  }
  abort() {
    this.aborted = true;
  }
}

export const child: Child = { id: 7, name: "रिया", grade: 2, avatar: "lion", reading_language: "hi", created_at: "2026-11-28T00:00:00Z" };
export const passage: Passage = { id: 4, grade: 2, language: "hi", text: "राम बाज़ार गया। उसने आम खरीदे।", source: "seed", level: 1 };

export function fakeResult(over: Partial<AssessResult> = {}): AssessResult {
  return {
    attempt_id: 42,
    language: "hi",
    transcript: "राम",
    word_results: [],
    insertions: 0,
    correct: 1,
    total: 6,
    cwpm: 30,
    accuracy: 0.5,
    duration_sec: 5,
    long_pauses: [],
    difficult_words: [],
    band: "yellow",
    change_vs_last: null,
    feedback_text_hi: "शाबाश",
    feedback_text_en: "Well done",
    feedback_source: "template",
    ...over,
  };
}
