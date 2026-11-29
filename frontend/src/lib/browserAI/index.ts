// In-browser AI manager (v4 hybrid). Opt-in downloads, status store, typed calls into the model worker.
// Speech: live highlighting during reading + private offline checking (instead of Chrome's Web Speech,
// which sends audio to Google). Text: new stories with the child's practice words (server validates them).
// Scores still come ONLY from the deterministic scorer; the server's Whisper pass gives the final score.
import { create } from "zustand";
import { safeGet, safeSet } from "@/lib/prefs";
import { toDevanagari } from "./translit";

export type Task = "asr" | "llm";
export type ModelState = "off" | "downloading" | "ready" | "error" | "unsupported";

/** Whisper small: base writes Hindi in Urdu script (measured), small writes Devanagari. */
export const ASR_MODEL = "onnx-community/whisper-small";
/** Gemma 3 1B instruct: small enough for a browser, multilingual enough for simple Hindi stories. */
export const LLM_MODEL = "onnx-community/gemma-3-1b-it-ONNX";
export const MODEL_SIZE_MB: Record<Task, number> = { asr: 250, llm: 1000 };

const OPT_IN_KEY = "padho-bolo:browser-ai";

interface Store {
  asr: ModelState;
  llm: ModelState;
  progress: Record<Task, number>;
  device: "webgpu" | "wasm" | null;
  error: string | null;
}

export const useBrowserAI = create<Store>(() => ({
  asr: "off",
  llm: "off",
  progress: { asr: 0, llm: 0 },
  device: null,
  error: null,
}));

export function isSupported(): boolean {
  return typeof window !== "undefined" && typeof Worker !== "undefined" && typeof WebAssembly !== "undefined";
}

async function pickDevice(): Promise<"webgpu" | "wasm"> {
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
    if (gpu && (await gpu.requestAdapter())) return "webgpu";
  } catch {
    /* fall through */
  }
  return "wasm";
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (t: string) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (ev: MessageEvent) => {
    const m = ev.data as
      | { type: "progress"; task: Task; progress: number }
      | { type: "ready"; task: Task; device: "webgpu" | "wasm" }
      | { type: "error"; task: Task; message: string }
      | { type: "result"; id: number; text: string }
      | { type: "failed"; id: number; message: string };
    const s = useBrowserAI.getState();
    if (m.type === "progress") useBrowserAI.setState({ progress: { ...s.progress, [m.task]: Math.max(s.progress[m.task], m.progress) } });
    else if (m.type === "ready") useBrowserAI.setState({ [m.task]: "ready", device: m.device, progress: { ...s.progress, [m.task]: 1 } } as Partial<Store>);
    else if (m.type === "error") useBrowserAI.setState({ [m.task]: "error", error: m.message } as Partial<Store>);
    else if (m.type === "result") {
      pending.get(m.id)?.resolve(m.text);
      pending.delete(m.id);
    } else if (m.type === "failed") {
      pending.get(m.id)?.reject(new Error(m.message));
      pending.delete(m.id);
    }
  };
  return worker;
}

function optIns(): Record<Task, boolean> {
  try {
    const v = JSON.parse(safeGet(OPT_IN_KEY) ?? "{}") as Partial<Record<Task, boolean>>;
    return { asr: v.asr === true, llm: v.llm === true };
  } catch {
    return { asr: false, llm: false };
  }
}

/** Download (first time) and load a model. Remembered, so it auto-loads from the browser cache next time. */
export async function enable(task: Task): Promise<void> {
  if (!isSupported()) {
    useBrowserAI.setState({ [task]: "unsupported" } as Partial<Store>);
    return;
  }
  const st = useBrowserAI.getState()[task];
  if (st === "ready" || st === "downloading") return;
  safeSet(OPT_IN_KEY, JSON.stringify({ ...optIns(), [task]: true }));
  useBrowserAI.setState({ [task]: "downloading", error: null } as Partial<Store>);
  const device = await pickDevice();
  getWorker().postMessage({ type: "load", task, model: task === "asr" ? ASR_MODEL : LLM_MODEL, device });
}

export function disable(task: Task): void {
  safeSet(OPT_IN_KEY, JSON.stringify({ ...optIns(), [task]: false }));
}

/** On app start: reload the models the parent enabled before (they come from the browser cache). */
export function autoLoad(): void {
  const o = optIns();
  if (o.asr) void enable("asr");
  if (o.llm) void enable("llm");
}

function call(msg: Record<string, unknown>, timeoutMs: number): Promise<string> {
  const id = nextId++;
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error("timeout"));
    }, timeoutMs);
    pending.set(id, {
      resolve: (t) => (clearTimeout(timer), resolve(t)),
      reject: (e) => (clearTimeout(timer), reject(e)),
    });
    getWorker().postMessage({ ...msg, id }, msg.audio instanceof Float32Array ? [msg.audio.buffer] : []);
  });
}

export function asrReady(): boolean {
  return useBrowserAI.getState().asr === "ready";
}

/** Transcribe 16 kHz mono float32 audio on this device. Hindi output is always Devanagari. */
export async function transcribe(audio: Float32Array, language: "hi" | "en", timeoutMs = 60_000): Promise<string> {
  const text = await call({ type: "transcribe", audio, language }, timeoutMs);
  return language === "hi" ? toDevanagari(text) : text;
}

export function llmReady(): boolean {
  return useBrowserAI.getState().llm === "ready";
}

export async function generate(system: string, prompt: string, maxNewTokens = 320): Promise<string> {
  return call({ type: "generate", system, prompt, maxNewTokens }, 180_000);
}

/** PCM16 LE frames → float32 [-1, 1] (16 kHz mono, as captured for the server). */
export function pcm16ToFloat32(frames: ArrayBuffer[]): Float32Array {
  const total = frames.reduce((n, f) => n + f.byteLength / 2, 0);
  const out = new Float32Array(total);
  let o = 0;
  for (const f of frames) {
    const v = new Int16Array(f);
    for (let i = 0; i < v.length; i++) out[o++] = v[i] / 32768;
  }
  return out;
}

/** Merge a new window's words into the running transcript: append after the longest overlap. */
export function mergeWords(sofar: string[], window: string[]): string[] {
  const max = Math.min(sofar.length, window.length);
  for (let k = max; k > 0; k--) {
    let same = true;
    for (let i = 0; i < k; i++) {
      if (sofar[sofar.length - k + i] !== window[i]) {
        same = false;
        break;
      }
    }
    if (same) return [...sofar, ...window.slice(k)];
  }
  // no overlap: the window may re-cover recent words — keep only words not already at the tail
  return [...sofar, ...window.filter((w) => !sofar.slice(-window.length).includes(w))];
}
