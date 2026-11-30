// Server-only text-to-speech with the open-weight Kokoro-82M model (Apache-2.0), via kokoro-js.
// One consistent female voice per language on every device:
//   English → af_heart (kokoro-js' own English pipeline)
//   Hindi   → hf_alpha (our Devanagari → IPA converter, lib/speech/hindiG2P.ts, fed straight to the model)
// The model (~92 MB, q8) is downloaded once from Hugging Face into TTS_MODEL_DIR (Docker bakes it into the
// image); the two voice files ship with the app (tts-voices/). Clips are cached in memory and on disk.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { hindiToChunks } from "./hindiG2P";

export const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
export const VOICES = { en: "af_heart", hi: "hf_alpha" } as const;
export type TtsLang = keyof typeof VOICES;
const SAMPLE_RATE = 24000;
const VERSION = "kokoro-v1-q8-1"; // part of the cache key: bump when the pipeline changes

export const modelDir = () => process.env.TTS_MODEL_DIR || path.join(os.tmpdir(), "padho-bolo-tts", "models");
const clipDir = () => process.env.TTS_CACHE_DIR || path.join(os.tmpdir(), "padho-bolo-tts", "clips");

type Kokoro = {
  generate: (text: string, o: { voice: string; speed: number }) => Promise<{ audio: Float32Array }>;
  tokenizer: (t: string, o: { truncation: boolean }) => { input_ids: { dims: number[]; constructor: new (...a: unknown[]) => unknown } };
  model: (inputs: Record<string, unknown>) => Promise<{ waveform: { data: Float32Array } }>;
};

type HfEnv = { env: { cacheDir: string } };

/**
 * Points the model cache of the @huggingface/transformers copy that kokoro-js uses at TTS_MODEL_DIR.
 * kokoro-js may be loaded as ESM or CommonJS (two separate module instances), so set both.
 */
async function setModelCache(dir: string): Promise<void> {
  // process.getBuiltinModule keeps webpack from analysing createRequire (Node ≥ 22.3).
  const { createRequire } = process.getBuiltinModule("node:module") as typeof import("node:module");
  const req = createRequire(path.join(process.cwd(), "package.json"));
  const fromKokoro = createRequire(req.resolve("kokoro-js"));
  const cjs = fromKokoro.resolve("@huggingface/transformers");
  try {
    (fromKokoro(cjs) as HfEnv).env.cacheDir = dir;
  } catch {
    /* ESM-only build */
  }
  const mjs = cjs.replace(/\.cjs$/, ".mjs");
  if (existsSync(mjs)) {
    const nodeImport = new Function("u", "return import(u)") as (u: string) => Promise<unknown>; // real Node import()
    ((await nodeImport(pathToFileURL(mjs).href)) as HfEnv).env.cacheDir = dir;
  }
}

let loading: Promise<Kokoro> | null = null;
export function loadKokoro(): Promise<Kokoro> {
  loading ??= (async () => {
    mkdirSync(modelDir(), { recursive: true });
    await setModelCache(modelDir()).catch(() => {});
    const { KokoroTTS } = (await import("kokoro-js")) as unknown as { KokoroTTS: { from_pretrained: (id: string, o: object) => Promise<Kokoro> } };
    return KokoroTTS.from_pretrained(MODEL_ID, { dtype: "q8", device: "cpu" });
  })().catch((e) => {
    loading = null;
    // A download cut off half-way leaves a truncated model file that would fail forever: remove it so
    // the next request downloads it again.
    if (/protobuf|parsing|invalid/i.test(String(e))) {
      try {
        rmSync(path.join(modelDir(), MODEL_ID), { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
    throw e;
  });
  return loading;
}

const voiceCache = new Map<string, Float32Array>();
function voice(id: string): Float32Array {
  let v = voiceCache.get(id);
  if (!v) {
    const b = readFileSync(path.join(process.cwd(), "tts-voices", `${id}.bin`));
    v = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    voiceCache.set(id, v);
  }
  return v;
}

/** One model call on an IPA phoneme string (Kokoro's limit is 510 tokens; we feed sentence-sized pieces). */
async function speakIpa(tts: Kokoro, ipa: string, voiceId: string, speed: number): Promise<Float32Array> {
  const { input_ids } = tts.tokenizer(ipa, { truncation: true });
  const n = Math.min(Math.max(input_ids.dims[input_ids.dims.length - 1] - 2, 0), 509);
  const style = voice(voiceId).slice(256 * n, 256 * n + 256);
  const T = input_ids.constructor; // the Tensor class of kokoro's own transformers copy
  const { waveform } = await tts.model({ input_ids, style: new T("float32", style, [1, 256]), speed: new T("float32", [speed], [1]) });
  return waveform.data;
}

/** Hindi: sentences of IPA (English words inside a Hindi message go through Kokoro's English pipeline). */
async function speakHindi(tts: Kokoro, text: string, speed: number): Promise<Float32Array[]> {
  const parts: Float32Array[] = [];
  let ipa = "";
  const flush = async () => {
    const s = ipa.trim();
    ipa = "";
    if (s.replace(/[.,?!;:—…\s]/g, "")) parts.push(await speakIpa(tts, s, VOICES.hi, speed));
  };
  for (const c of hindiToChunks(text)) {
    if (c.kind === "latin") {
      await flush();
      parts.push((await tts.generate(c.text, { voice: VOICES.en, speed })).audio);
    } else if (c.kind === "punct") {
      ipa = ipa.replace(/ $/, "") + c.ipa + " ";
      if (/[.?!]/.test(c.ipa) || ipa.length > 300) await flush();
    } else {
      ipa += c.ipa + " ";
      if (ipa.length > 380) await flush();
    }
  }
  await flush();
  return parts;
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
  const tts = await loadKokoro();
  let parts: Float32Array[];
  if (lang === "hi") parts = await speakHindi(tts, clean, s);
  else parts = [(await tts.generate(clean, { voice: VOICES.en, speed: s })).audio];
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
