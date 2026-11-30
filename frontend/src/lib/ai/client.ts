// Browser side of the optional AI wording (Next.js route handlers in app/api/ai/*). Every call is
// best-effort with a short timeout: null → the app keeps its built-in template / bundled story.
import type { ReadingLanguage } from "@contracts/types";
import type { FeedbackFacts } from "./rules";

async function post<T>(path: string, body: unknown, timeoutMs: number): Promise<T | null> {
  if (typeof window === "undefined" || typeof fetch !== "function") return null;
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Gemini-phrased Hindi feedback for a reading, or null. */
export async function aiFeedback(facts: FeedbackFacts, timeoutMs = 9000): Promise<string | null> {
  const r = await post<{ text: string | null }>("/api/ai/feedback", facts, timeoutMs);
  return r?.text ?? null;
}

/** A new validated story using the practice words, or null. */
export async function aiStory(
  req: { grade: number; level: number | null; language: ReadingLanguage; targets: string[] },
  timeoutMs = 20000,
): Promise<string | null> {
  const r = await post<{ text: string | null }>("/api/ai/story", req, timeoutMs);
  return r?.text ?? null;
}

/** Is server-side AI configured? (cached for the page's lifetime) */
let status: Promise<boolean> | null = null;
export function aiAvailable(): Promise<boolean> {
  if (typeof window === "undefined" || typeof fetch !== "function") return Promise.resolve(false);
  status ??= fetch("/api/ai/status", { signal: AbortSignal.timeout(5000) })
    .then((r) => (r.ok ? (r.json() as Promise<{ llm?: boolean }>) : { llm: false }))
    .then((j) => j.llm === true)
    .catch(() => false);
  return status;
}
