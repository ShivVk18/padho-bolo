// POST /api/ai/story — a NEW story with the child's practice words, written by the LLM and validated
// exactly like the old server generator (script, length for grade/level, contains every target word,
// child-safe blocklist). Up to 2 tries; { text: null } → the app uses a bundled story.
import { cleanStory, storyPrompt, storyTargets, STORY_SYSTEM, validateStory } from "@/lib/ai/rules";
import { llmGenerate } from "@/lib/ai/llm.server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ text: null, error: "bad_json" }, { status: 400 });
  }
  const language = b.language === "en" ? "en" : "hi";
  const grade = [1, 2, 3].includes(Number(b.grade)) ? Number(b.grade) : 2;
  const level = Number.isFinite(Number(b.level)) ? Number(b.level) : null;
  const targets = storyTargets((Array.isArray(b.targets) ? b.targets : []).map((w) => String(w).trim()), language);
  if (!targets.length) return Response.json({ text: null });
  for (let i = 0; i < 2; i++) {
    const raw = await llmGenerate(storyPrompt(grade, targets, language, level), { system: STORY_SYSTEM, temperature: 0.7, maxTokens: 4096 });
    if (raw === null) break;
    const text = cleanStory(raw, language);
    if (validateStory(text, grade, targets, language, level)) return Response.json({ text, targets });
  }
  return Response.json({ text: null });
}
