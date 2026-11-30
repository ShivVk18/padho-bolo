// New stories with the child's practice words, stored on this device (IndexedDB `passages`).
// Written by Gemini (server route) or by the open LLM running in this browser (Gemma), and validated
// with the same rules either way (lib/ai/rules.ts). Never blocks reading: null → a bundled story.
import type { Child, Grade, Level, Passage, ReadingLanguage } from "@contracts/types";
import { aiAvailable, aiStory } from "@/lib/ai/client";
import { cleanStory, storyPrompt, storyTargets, STORY_SYSTEM, validateStory, wordRange } from "@/lib/ai/rules";
import { generate, llmReady } from "@/lib/browserAI";
import { getDb } from "@/lib/db";
import { cachedLevel } from "@/lib/levelCache";
import { localPracticeWords } from "@/lib/practiceQueries";
import { normaliseWord, tokenise } from "@/lib/scoring";

const langOf = (c: Pick<Child, "reading_language">): ReadingLanguage => (c.reading_language === "en" ? "en" : "hi");

async function targetsFor(child: Child, language: ReadingLanguage): Promise<string[]> {
  const list = await localPracticeWords(child.id, language);
  return storyTargets(list.words.map((w) => w.word), language);
}

async function save(child: Child, language: ReadingLanguage, level: number, text: string): Promise<Passage> {
  const p: Passage = {
    id: 900_000_000 + Math.floor(Math.random() * 99_999_999),
    grade: child.grade as Grade,
    language,
    level: level as Level,
    source: "generated",
    text,
  };
  await getDb().passages.put(p);
  return p;
}

/** An unread generated story that already contains a practice word (no new generation needed). */
async function reusable(child: Child, language: ReadingLanguage, targets: string[]): Promise<Passage | null> {
  const db = getDb();
  const read = new Set((await db.attempts.where("child_id").equals(child.id).toArray()).map((a) => a.passage_id));
  const keys = new Set(targets.map(normaliseWord));
  const gens = (await db.passages.where("language").equals(language).toArray()).filter(
    (p) => p.source === "generated" && p.grade === child.grade && !read.has(p.id),
  );
  return gens.find((p) => tokenise(p.text).some((t) => keys.has(normaliseWord(t)))) ?? null;
}

/** For the next reading: a practice-word story if one exists or Gemini can write it, else null. */
export async function practiceStory(child: Child): Promise<Passage | null> {
  try {
    const language = langOf(child);
    const targets = await targetsFor(child, language);
    if (!targets.length) return null;
    const again = await reusable(child, language, targets);
    if (again) return again;
    if (!(await aiAvailable())) return null;
    const level = cachedLevel(child.id, language) ?? 1;
    const text = await aiStory({ grade: child.grade, level, language, targets });
    return text ? await save(child, language, level, text) : null;
  } catch {
    return null;
  }
}

/** "New story" button: Gemini on the server first, else the open LLM in this browser. Throws if neither works. */
export async function createStory(child: Child, tries = 3): Promise<Passage> {
  const language = langOf(child);
  const level = cachedLevel(child.id, language) ?? 1;
  const targets = await targetsFor(child, language);
  // With no practice words yet, Gemini still writes a fresh story at the child's class and level.
  if (await aiAvailable()) {
    const text = await aiStory({ grade: child.grade, level, language, targets });
    if (text) return save(child, language, level, text);
  }
  if (!llmReady()) throw new Error("story_unavailable");
  const [, max] = wordRange(child.grade, level);
  for (let i = 0; i < tries; i++) {
    const raw = await generate(STORY_SYSTEM, storyPrompt(child.grade, targets, language, level), Math.min(600, max * 6));
    const text = cleanStory(raw, language);
    if (validateStory(text, child.grade, targets, language, level)) return save(child, language, level, text);
  }
  throw new Error("story_invalid");
}
