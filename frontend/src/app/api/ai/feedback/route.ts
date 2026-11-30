// POST /api/ai/feedback — Hindi feedback for one reading, phrased by the LLM and strictly validated
// (Devanagari, contains today's exact score, ≤ 60 words). { text: null } → the app keeps its template.
import { cleanLlmText, FEEDBACK_SYSTEM, feedbackPrompt, isValidHindi, type FeedbackFacts } from "@/lib/ai/rules";
import { llmGenerate } from "@/lib/ai/llm.server";

export const dynamic = "force-dynamic";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ text: null, error: "bad_json" }, { status: 400 });
  }
  const cwpm = int(b.cwpm);
  if (cwpm === null || cwpm <= 0 || int(b.correct) === 0) return Response.json({ text: null });
  const facts: FeedbackFacts = {
    name: str(b.name, 40) || "बच्चे",
    cwpm,
    change_vs_last: int(b.change_vs_last),
    difficult_words: (Array.isArray(b.difficult_words) ? b.difficult_words : []).map((w) => str(w, 40)).filter(Boolean).slice(0, 3),
    band: ["green", "yellow", "red"].includes(String(b.band)) ? String(b.band) : "yellow",
    streak_days: Math.max(0, int(b.streak_days) ?? 0),
    language: b.language === "en" ? "en" : "hi",
  };
  const raw = await llmGenerate(feedbackPrompt(facts), { system: FEEDBACK_SYSTEM });
  if (raw === null) return Response.json({ text: null });
  const text = cleanLlmText(raw);
  return Response.json({ text: isValidHindi(text, cwpm) ? text : null });
}
