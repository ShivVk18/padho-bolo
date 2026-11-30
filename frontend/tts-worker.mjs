// Worker thread for the Kokoro voice (see src/lib/speech/kokoro.server.ts). onnxruntime-node runs the
// model synchronously, so it lives here: the web server's own thread stays free to serve pages.
// Messages in:  { id, type: "load" } | { id, type: "speak", ops: [{ k: "ipa", s, voice } | { k: "en", text, voice }], speed }
// Messages out: { id, ok: true, parts?: Float32Array[] } | { id, ok: false, error }
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parentPort, workerData } from "node:worker_threads";

const { cwd, modelDir, modelId } = workerData;

async function setModelCache() {
  const nm = path.join(cwd, "node_modules");
  const file = [
    path.join(nm, "kokoro-js", "node_modules", "@huggingface", "transformers", "dist", "transformers.node.mjs"),
    path.join(nm, "@huggingface", "transformers", "dist", "transformers.node.mjs"),
  ].find((f) => existsSync(f));
  if (!file) return false;
  (await import(pathToFileURL(file).href)).env.cacheDir = modelDir;
  return true;
}

let loading = null;
function load() {
  loading ??= (async () => {
    if (!(await setModelCache().catch(() => false))) console.info("[tts] could not point the model cache at TTS_MODEL_DIR");
    const kokoroFile = path.join(cwd, "node_modules", "kokoro-js", "dist", "kokoro.js");
    const { KokoroTTS } = await import(existsSync(kokoroFile) ? pathToFileURL(kokoroFile).href : "kokoro-js");
    return KokoroTTS.from_pretrained(modelId, { dtype: "q8", device: "cpu" });
  })().catch((e) => {
    loading = null;
    // A download cut off half-way leaves a truncated model file: remove exactly that file so the next try re-downloads it.
    const bad = /Load model from (.+?\.onnx) failed/.exec(String(e))?.[1];
    if (bad && /protobuf|parsing/i.test(String(e))) rmSync(bad, { force: true });
    throw e;
  });
  return loading;
}

const voices = new Map();
function voice(id) {
  let v = voices.get(id);
  if (!v) {
    const b = readFileSync(path.join(cwd, "tts-voices", `${id}.bin`));
    v = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    voices.set(id, v);
  }
  return v;
}

/** One model call on an IPA phoneme string (Kokoro's limit is 510 tokens; callers send sentence-sized pieces). */
async function speakIpa(tts, ipa, voiceId, speed) {
  const { input_ids } = tts.tokenizer(ipa, { truncation: true });
  const n = Math.min(Math.max(input_ids.dims.at(-1) - 2, 0), 509);
  const style = voice(voiceId).slice(256 * n, 256 * n + 256);
  const T = input_ids.constructor; // the Tensor class of kokoro's own transformers copy
  const { waveform } = await tts.model({ input_ids, style: new T("float32", style, [1, 256]), speed: new T("float32", [speed], [1]) });
  return waveform.data;
}

parentPort.on("message", async (m) => {
  try {
    const tts = await load();
    if (m.type === "load") return parentPort.postMessage({ id: m.id, ok: true });
    const parts = [];
    for (const op of m.ops) {
      if (op.k === "ipa") parts.push(await speakIpa(tts, op.s, op.voice, m.speed));
      else parts.push((await tts.generate(op.text, { voice: op.voice, speed: m.speed })).audio);
    }
    parentPort.postMessage({ id: m.id, ok: true, parts }, parts.map((p) => p.buffer));
  } catch (e) {
    parentPort.postMessage({ id: m.id, ok: false, error: e instanceof Error ? e.message : String(e) });
  }
});
