// Downloads the Kokoro TTS model (q8, ~92 MB) into TTS_MODEL_DIR (default: <tmp>/padho-bolo-tts/models),
// in the cache layout @huggingface/transformers expects. Each file is written to a temporary name and
// renamed only when complete, so an interrupted download never leaves a truncated model behind.
//   npm run tts:fetch            (Docker runs this while building the image)
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "onnx/model_quantized.onnx"];
const dir = path.join(process.env.TTS_MODEL_DIR || path.join(os.tmpdir(), "padho-bolo-tts", "models"), MODEL);

for (const f of FILES) {
  const dest = path.join(dir, f);
  const url = `https://huggingface.co/${MODEL}/resolve/main/${f}`;
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${f}: HTTP ${res.status}`);
  const size = Number(res.headers.get("content-length") || 0);
  if (existsSync(dest) && size && statSync(dest).size === size) {
    await res.body.cancel();
    console.log(`ok (cached) ${f}`);
    continue;
  }
  mkdirSync(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.part`;
  rmSync(tmp, { force: true });
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
  if (size && statSync(tmp).size !== size) throw new Error(`${f}: incomplete download`);
  renameSync(tmp, dest);
  console.log(`ok ${f} (${(statSync(dest).size / 1e6).toFixed(1)} MB)`);
}
console.log(`Kokoro model ready in ${dir}`);
