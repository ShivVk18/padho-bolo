/// <reference lib="webworker" />
// Open models running IN THE BROWSER (transformers.js, ONNX Runtime Web: WebGPU when available, else WASM).
// Speech: Whisper (live highlighting + private offline checking). Text: a small instruct LLM (new stories).
// Nothing leaves the device; models are downloaded once from the Hugging Face hub and cached by the browser.
import { env, pipeline, type AutomaticSpeechRecognitionPipeline, type TextGenerationPipeline } from "@huggingface/transformers";

env.allowLocalModels = false;

type Task = "asr" | "llm";
type In =
  | { type: "load"; task: Task; model: string; device: "webgpu" | "wasm" }
  | { type: "transcribe"; id: number; audio: Float32Array; language: "hi" | "en" }
  | { type: "generate"; id: number; system: string; prompt: string; maxNewTokens: number };

let asr: AutomaticSpeechRecognitionPipeline | null = null;
let llm: TextGenerationPipeline | null = null;
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);

async function load(task: Task, model: string, device: "webgpu" | "wasm") {
  const progress_callback = (p: { status: string; progress?: number; file?: string }) => {
    if (p.status === "progress" && typeof p.progress === "number") post({ type: "progress", task, file: p.file, progress: p.progress / 100 });
  };
  if (task === "asr") {
    asr = (await pipeline("automatic-speech-recognition", model, {
      device,
      dtype: device === "webgpu" ? { encoder_model: "fp16", decoder_model_merged: "q4" } : "q8",
      progress_callback,
    })) as AutomaticSpeechRecognitionPipeline;
  } else {
    llm = (await pipeline("text-generation", model, {
      device,
      dtype: device === "webgpu" ? "q4f16" : "q4",
      progress_callback,
    })) as TextGenerationPipeline;
  }
  post({ type: "ready", task, device });
}

self.onmessage = async (ev: MessageEvent<In>) => {
  const m = ev.data;
  try {
    if (m.type === "load") {
      await load(m.task, m.model, m.device);
    } else if (m.type === "transcribe") {
      if (!asr) throw new Error("asr_not_loaded");
      const out = (await asr(m.audio, {
        language: m.language === "hi" ? "hindi" : "english",
        task: "transcribe",
        chunk_length_s: 30,
        stride_length_s: 5,
      })) as { text: string } | { text: string }[];
      const text = Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text;
      post({ type: "result", id: m.id, text });
    } else if (m.type === "generate") {
      if (!llm) throw new Error("llm_not_loaded");
      const out = (await llm(
        [
          { role: "system", content: m.system },
          { role: "user", content: m.prompt },
        ],
        { max_new_tokens: m.maxNewTokens, do_sample: true, temperature: 0.7, top_p: 0.9 },
      )) as { generated_text: { role: string; content: string }[] | string }[];
      const g = out[0]?.generated_text;
      const text = Array.isArray(g) ? (g[g.length - 1]?.content ?? "") : String(g ?? "");
      post({ type: "result", id: m.id, text });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (m.type === "load") post({ type: "error", task: m.task, message: msg });
    else post({ type: "failed", id: (m as { id: number }).id, message: msg });
  }
};
