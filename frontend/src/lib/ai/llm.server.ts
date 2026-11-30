// Server-only LLM client for the Next.js route handlers (never imported by client code).
// Any OpenAI-compatible chat API; Gemini by default (LLM_API_KEY from Google AI Studio).
// Never throws: every failure (no key, timeout, quota, bad JSON, cut-off output) returns null and
// the caller falls back to templates. A failure also pauses calls for 30 s so screens don't wait.
const env = (k: string) => (process.env[k] ?? "").trim();

export function llmConfig() {
  const baseUrl = (env("LLM_BASE_URL") || "https://generativelanguage.googleapis.com/v1beta/openai").replace(/\/+$/, "");
  return {
    apiKey: env("LLM_API_KEY"),
    baseUrl,
    model: env("LLM_MODEL") || "gemini-3.8-flash",
    timeoutMs: Math.max(1, Number(env("LLM_TIMEOUT_SEC") || 15)) * 1000,
    // Gemini 3.x always "thinks" ("none"/"minimal" are rejected); "low" keeps it fast and cheap.
    reasoningEffort: env("LLM_REASONING_EFFORT") || (baseUrl.includes("generativelanguage.googleapis.com") ? "low" : ""),
    enabled: env("LLM_ENABLED").toLowerCase() !== "false",
  };
}

/** An LLM is configured (a key, or a keyless local OpenAI-compatible server such as Ollama's /v1). */
export function llmConfigured(): boolean {
  const c = llmConfig();
  return c.enabled && (!!c.apiKey || !!env("LLM_BASE_URL"));
}

let pausedUntil = 0;

export async function llmGenerate(
  prompt: string,
  opts: { system?: string; temperature?: number; maxTokens?: number } = {},
): Promise<string | null> {
  if (!llmConfigured() || Date.now() < pausedUntil) return null;
  const c = llmConfig();
  const messages = [...(opts.system ? [{ role: "system", content: opts.system }] : []), { role: "user", content: prompt }];
  const body: Record<string, unknown> = {
    model: c.model,
    messages,
    temperature: opts.temperature ?? 0.2,
    // Generous ceiling: thinking may count towards it. The validators enforce the real length limits.
    max_tokens: opts.maxTokens ?? 2048,
  };
  if (c.reasoningEffort) body.reasoning_effort = c.reasoningEffort;
  try {
    const res = await fetch(`${c.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(c.apiKey ? { Authorization: `Bearer ${c.apiKey}` } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(c.timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { choices?: { finish_reason?: string; message?: { content?: unknown } }[] };
    const choice = data.choices?.[0];
    if (!choice || choice.finish_reason === "length") return null; // cut off → template
    const text = choice.message?.content;
    return typeof text === "string" ? text : null;
  } catch (e) {
    console.info(`[ai] LLM call failed (${e instanceof Error ? e.message : String(e)}); using templates`);
    pausedUntil = Date.now() + 30_000;
    return null;
  }
}

/** Test hook. */
export function resetLlmPause() {
  pausedUntil = 0;
}
