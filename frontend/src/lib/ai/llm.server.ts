// Server-only Gemini client for the Next.js route handlers (never imported by client code), using
// Google's own SDK (@google/genai) with a key from Google AI Studio.
// Never throws: every failure (no key, timeout, quota, safety block, cut-off output) returns null and
// the caller falls back to templates. A failure also pauses calls for 30 s so screens don't wait.
import { GoogleGenAI, ThinkingLevel } from "@google/genai";

const env = (...keys: string[]) => {
  for (const k of keys) {
    const v = (process.env[k] ?? "").trim();
    if (v) return v;
  }
  return "";
};

const LEVELS: Record<string, ThinkingLevel> = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
};

export function llmConfig() {
  const model = env("GEMINI_MODEL", "LLM_MODEL") || "gemini-3.8-flash";
  const level = (env("GEMINI_THINKING_LEVEL") || "low").toLowerCase();
  return {
    // GEMINI_API_KEY (Google AI Studio); LLM_API_KEY still works for existing .env files.
    apiKey: env("GEMINI_API_KEY", "LLM_API_KEY"),
    model,
    // Optional: only for tests or a proxy in front of the Gemini API.
    baseUrl: env("GEMINI_BASE_URL") || undefined,
    timeoutMs: Math.max(1, Number(env("GEMINI_TIMEOUT_SEC", "LLM_TIMEOUT_SEC") || 15)) * 1000,
    // Gemini 3 always thinks; "low" keeps it fast and cheap. Older 2.x models don't take a level.
    thinkingLevel: /^gemini-[12]\./.test(model) || level === "off" ? undefined : (LEVELS[level] ?? ThinkingLevel.LOW),
    enabled: env("LLM_ENABLED").toLowerCase() !== "false",
  };
}

/** Is Gemini configured (a key is set)? */
export function llmConfigured(): boolean {
  const c = llmConfig();
  return c.enabled && !!c.apiKey;
}

let pausedUntil = 0;

export async function llmGenerate(
  prompt: string,
  opts: { system?: string; temperature?: number; maxTokens?: number } = {},
): Promise<string | null> {
  if (!llmConfigured() || Date.now() < pausedUntil) return null;
  const c = llmConfig();
  try {
    const ai = new GoogleGenAI({ apiKey: c.apiKey, httpOptions: { baseUrl: c.baseUrl, timeout: c.timeoutMs } });
    const res = await ai.models.generateContent({
      model: c.model,
      contents: prompt,
      config: {
        systemInstruction: opts.system,
        temperature: opts.temperature ?? 0.2,
        // Generous ceiling (thinking may count towards it); the validators enforce the real limits.
        maxOutputTokens: opts.maxTokens ?? 2048,
        ...(c.thinkingLevel ? { thinkingConfig: { thinkingLevel: c.thinkingLevel } } : {}),
        abortSignal: AbortSignal.timeout(c.timeoutMs),
      },
    });
    const candidate = res.candidates?.[0];
    if (!candidate || candidate.finishReason === "MAX_TOKENS") return null; // cut off → template
    const text = res.text;
    return typeof text === "string" && text.trim() ? text : null;
  } catch (e) {
    console.info(`[ai] Gemini call failed (${e instanceof Error ? e.message.slice(0, 160) : String(e)}); using templates`);
    pausedUntil = Date.now() + 30_000;
    return null;
  }
}

/** Test hook. */
export function resetLlmPause() {
  pausedUntil = 0;
}
