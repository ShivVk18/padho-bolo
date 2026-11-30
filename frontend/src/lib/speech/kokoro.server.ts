// Server-only text-to-speech with the open-weight Kokoro-82M model (Apache-2.0), via kokoro-js.
// One consistent female voice per language on every device:
//   English → af_heart (kokoro-js' own English pipeline)
//   Hindi   → hf_alpha (our Devanagari → IPA converter, lib/speech/hindiG2P.ts, fed straight to the model)
// The model runs in a worker thread (tts-worker.mjs), so pages stay fast while it speaks.
// The model (~92 MB, q8) is downloaded once from Hugging Face into TTS_MODEL_DIR (Docker bakes it into the
// image); the two voice files ship with the app (tts-voices/). Clips are cached in memory and on disk.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { hindiToChunks } from "./hindiG2P";

export const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
export const VOICES = { en: "af_heart", hi: "hf_alpha" } as const;
export type TtsLang = keyof typeof VOICES;
const SAMPLE_RATE = 24000;
const VERSION = "kokoro-v1-q8-1"; // part of the cache key: bump when the pipeline changes

export const modelDir = () => process.env.TTS_MODEL_DIR || path.join(os.tmpdir(), "padho-bolo-tts", "models");
const clipDir = () => process.env.TTS_CACHE_DIR || path.join(os.tmpdir(), "padho-bolo-tts", "clips");

type Op = { k: "ipa"; s: string; voice: string } | { k: "en"; text: string; voice: string };
type Reply = { id: number; ok: boolean; parts?: Float32Array[]; error?: string };
type NodeWorker = import("node:worker_threads").Worker;

// The model runs in a worker thread (tts-worker.mjs): onnxruntime-node computes synchronously, and on
// the server's own thread every page request would wait behind the voice.
let worker: NodeWorker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (r: Reply) => void; reject: (e: Error) => void }>();

function getWorker(): NodeWorker {
  if (worker) return worker;
  // process.getBuiltinModule keeps webpack from bundling worker_threads.
  const { Worker } = process.getBuiltinModule("node:worker_threads") as typeof import("node:worker_threads");
  mkdirSync(modelDir(), { recursive: true });
  const w = new Worker(path.join(process.cwd(), "tts-worker.mjs"), {
    workerData: { cwd: process.cwd(), modelDir: modelDir(), modelId: MODEL_ID },
  });
  w.on("message", (r: Reply) => {
    const p = pending.get(r.id);
    pending.delete(r.id);
    if (p) p.resolve(r);
  });
  const fail = (e: unknown) => {
    worker = null;
    for (const p of pending.values()) p.reject(e instanceof Error ? e : new Error(String(e)));
    pending.clear();
  };
  w.on("error", fail);
  w.on("exit", (code) => code !== 0 && fail(new Error(`tts worker exited (${code})`)));
  w.unref();
  worker = w;
  return w;
}

function call(msg: { type: "load" } | { type: "speak"; ops: Op[]; speed: number }): Promise<Float32Array[]> {
  const id = nextId++;
  return new Promise<Reply>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ ...msg, id });
  }).then((r) => {
    if (!r.ok) throw new Error(r.error ?? "tts_failed");
    return r.parts ?? [];
  });
}

/** Never called: lets the build's file tracing ship kokoro-js (and its transformers/onnxruntime copy) for the worker. */
export const traceKokoroForWorker = () => import("kokoro-js");

/** Loads the model (in the worker). */
export async function loadKokoro(): Promise<void> {
  await call({ type: "load" });
}

/** Hindi: sentences of IPA; English words inside a Hindi message go through Kokoro's English pipeline. */
function hindiOps(text: string): Op[] {
  const ops: Op[] = [];
  let ipa = "";
  const flush = () => {
    const s = ipa.trim();
    ipa = "";
    if (s.replace(/[.,?!;:—…\s]/g, "")) ops.push({ k: "ipa", s, voice: VOICES.hi });
  };
  for (const c of hindiToChunks(text)) {
    if (c.kind === "latin") {
      flush();
      ops.push({ k: "en", text: c.text, voice: VOICES.en });
    } else if (c.kind === "punct") {
      ipa = ipa.replace(/ $/, "") + c.ipa + " ";
      if (/[.?!]/.test(c.ipa) || ipa.length > 300) flush();
    } else {
      ipa += c.ipa + " ";
      if (ipa.length > 380) flush();
    }
  }
  flush();
  return ops;
}

const pause = (ms: number) => new Float32Array(Math.round((SAMPLE_RATE * ms) / 1000));

function toWav(parts: Float32Array[]): Buffer {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const buf = Buffer.alloc(44 + total * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + total * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(total * 2, 40);
  let o = 44;
  for (const p of parts)
    for (let i = 0; i < p.length; i++, o += 2) buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(p[i] * 32767))), o);
  return buf;
}

const memory = new Map<string, Buffer>();
const MEMORY_MAX = 300;

/** WAV audio for `text` in `lang` (cached). `speed` 0.5–2 (1 = natural). */
export async function synthesize(text: string, lang: TtsLang, speed = 1): Promise<Buffer> {
  const clean = text.replace(/\s+/g, " ").trim().slice(0, 1200);
  const s = Math.round(Math.max(0.5, Math.min(2, speed)) * 100) / 100;
  const key = createHash("sha1").update(`${VERSION}|${lang}|${s}|${clean}`).digest("hex");
  const hit = memory.get(key);
  if (hit) return hit;
  const file = path.join(clipDir(), `${key}.wav`);
  try {
    if (existsSync(file)) {
      const b = readFileSync(file);
      remember(key, b);
      return b;
    }
  } catch {
    /* fall through */
  }
  const ops: Op[] = lang === "hi" ? hindiOps(clean) : [{ k: "en", text: clean, voice: VOICES.en }];
  const parts = ops.length ? await call({ type: "speak", ops, speed: s }) : [];
  const wav = toWav(parts.flatMap((p, i) => (i ? [pause(120), p] : [p])));
  remember(key, wav);
  try {
    mkdirSync(clipDir(), { recursive: true });
    writeFileSync(file, wav);
  } catch {
    /* read-only disk: memory cache only */
  }
  return wav;
}

function remember(key: string, wav: Buffer) {
  if (memory.size >= MEMORY_MAX) memory.delete(memory.keys().next().value as string);
  memory.set(key, wav);
}
