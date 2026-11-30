// Prompts and validators for the optional LLM (Gemini or any OpenAI-compatible API), ported from the
// former FastAPI backend (app/feedback.py, app/passages.py). Pure functions: used by the Next.js
// route handlers (app/api/ai/*) and by the story writer (lib/localStory.ts).
// The LLM only PHRASES text. Numbers always come from the deterministic scorer, and every output is
// validated; anything that fails falls back to the built-in templates / bundled stories.
import type { ReadingLanguage } from "@contracts/types";
import { normaliseWord, tokenise } from "@/lib/scoring";

// ---------------------------------------------------------------- feedback
export const FEEDBACK_SYSTEM =
  "You write short spoken messages in very simple Hindi (Devanagari script only) for a " +
  "parent in India who cannot read. You are warm and encouraging and never shame the child. " +
  "You never invent or change numbers; you only use the numbers you are given.";

export const MAX_FEEDBACK_WORDS = 60;

const LANG_NAME_HI: Record<string, string> = { hi: "हिंदी", en: "अंग्रेज़ी" };
const LANG_NAME_EN: Record<string, string> = { hi: "Hindi", en: "English" };

export interface FeedbackFacts {
  name: string;
  cwpm: number;
  change_vs_last: number | null;
  difficult_words: string[];
  band: string;
  streak_days: number;
  language: ReadingLanguage;
}

export function feedbackPrompt(f: FeedbackFacts): string {
  const c = f.change_vs_last;
  const change =
    c === null
      ? "This is the child's first reading (no previous score)."
      : c > 0
        ? `${c} more correct words per minute than last time (improved).`
        : c === 0
          ? "Same score as last time."
          : `${-c} fewer correct words per minute than last time (a small dip; be gentle).`;
  const words = f.difficult_words.length ? f.difficult_words.slice(0, 3).join(", ") : "none";
  const band =
    ({ green: "very good (green)", yellow: "getting there (yellow)", red: "needs more practice (red)" } as Record<string, string>)[f.band] ??
    f.band;
  const langHi = LANG_NAME_HI[f.language] ?? LANG_NAME_HI.hi;
  const langEn = LANG_NAME_EN[f.language] ?? LANG_NAME_EN.hi;
  return (
    "Write feedback for the parent about today's reading.\n" +
    `- Child's name: ${f.name}\n` +
    `- The child read a story in: ${langEn} (say '${langHi} में')\n` +
    `- Correct words per minute (CWPM) today: ${f.cwpm}\n` +
    `- Change vs last time: ${change}\n` +
    `- Words the child found difficult: ${words}\n` +
    `- Level: ${band}\n` +
    `- Days in a row of practice: ${f.streak_days}\n\n` +
    "Rules:\n" +
    "- 2 or 3 short, warm sentences in very simple Hindi, Devanagari script only, no English.\n" +
    "- At most 40 words.\n" +
    `- You MUST say the number ${f.cwpm} exactly, as 'शब्द प्रति मिनट'.\n` +
    "- Mention up to 2 difficult words in quotes exactly as written (even if they are English words) " +
    "and say we will practise them tomorrow.\n" +
    "- Encouraging, never shaming. Do not invent any other numbers.\n" +
    "- Output only the message, nothing else."
  );
}

export function cleanLlmText(text: string): string {
  let t = text.trim();
  t = t.replace(/^(?:\*\*)?(?:feedback|response|उत्तर|जवाब)\s*[:：]\s*/i, "");
  t = t.trim().replace(/^["“”'`]+|["“”'`]+$/g, "").trim();
  t = t.replace(/[*_#`]+/g, "");
  return t.replace(/\s+/g, " ").trim();
}

const DEVA_DIGITS = "०१२३४५६७८९";
const toDevaDigits = (s: string) => s.replace(/[0-9]/g, (d) => DEVA_DIGITS[Number(d)]);

export function containsNumber(text: string, n: number): boolean {
  for (const form of new Set([String(n), toDevaDigits(String(n))])) {
    const esc = form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(?<![0-9०-९])${esc}(?![0-9०-९])`).test(text)) return true;
  }
  return false;
}

export function devanagariRatio(text: string): number {
  let deva = 0;
  let other = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp >= 0x0900 && cp <= 0x097f) {
      if (ch === "।" || ch === "॥" || (ch >= "०" && ch <= "९")) continue;
      deva++;
    } else if (/\p{L}/u.test(ch)) other++;
  }
  const letters = deva + other;
  return letters ? deva / letters : 0;
}

const LATIN_RUN = /[A-Za-z]+(?:[\s,.'’-]+[A-Za-z]+){2,}/;

export function isValidHindi(text: string, requiredNumber: number | null, maxWords = MAX_FEEDBACK_WORDS): boolean {
  if (!text || !text.trim()) return false;
  if (requiredNumber !== null && !containsNumber(text, requiredNumber)) return false;
  if (devanagariRatio(text) < 0.7) return false;
  if (text.split(/\s+/).filter(Boolean).length > maxWords) return false;
  if (LATIN_RUN.test(text)) return false;
  return true;
}

// ---------------------------------------------------------------- stories
export const STORY_SYSTEM =
  "You write very short, kind, original children's stories in simple language. Output only the story text.";

export const MAX_TARGET_WORDS = 3;
const MAX_LEVEL = 5;

const GRADE_WORDS: Record<number, [number, number]> = { 1: [20, 30], 2: [40, 50], 3: [60, 70] };
const LEVEL_WORDS: Record<number, Record<number, [number, number]>> = {
  1: { 1: [12, 18], 2: [16, 22], 3: [20, 26], 4: [24, 30], 5: [28, 36] },
  2: { 1: [30, 38], 2: [35, 42], 3: [40, 46], 4: [44, 50], 5: [48, 56] },
  3: { 1: [50, 58], 2: [55, 62], 3: [60, 66], 4: [63, 70], 5: [66, 78] },
};

/** Inclusive word-count range for a grade (and level, if given). */
export function wordRange(grade: number, level?: number | null): [number, number] {
  if (level === undefined || level === null) return GRADE_WORDS[grade] ?? GRADE_WORDS[2];
  const table = LEVEL_WORDS[grade] ?? LEVEL_WORDS[2];
  return table[Math.max(1, Math.min(MAX_LEVEL, Math.trunc(level)))] ?? table[1];
}

const BLOCKLIST_RAW = [
  "मार", "मारा", "मारी", "मारे", "मारो", "मारना", "मर", "मरा", "मरी", "मरे", "मरना", "मौत", "मृत्यु",
  "हत्या", "खून", "ख़ून", "लाश", "बंदूक", "गोली", "चाकू", "तलवार", "बम", "युद्ध", "लड़ाई",
  "शराब", "दारू", "सिगरेट", "बीड़ी", "तंबाकू", "नशा", "ज़हर", "जहर", "गाली", "पिटाई", "चोट",
  "भूत", "डरावना", "डरावनी", "चुड़ैल", "खूनी", "अपहरण", "चोरी", "चोर", "आत्महत्या", "बलात्कार",
  "मूर्ख", "बेवकूफ़", "पागल", "गंदा", "कमीना",
  "kill", "killed", "kills", "killing", "dead", "death", "die", "died", "dies", "murder", "blood", "bloody",
  "gun", "guns", "shoot", "shot", "knife", "sword", "bomb", "war", "fight", "fighting", "hit", "beat",
  "alcohol", "beer", "wine", "drunk", "cigarette", "smoke", "smoking", "drug", "drugs", "poison",
  "ghost", "ghosts", "scary", "witch", "kidnap", "steal", "stole", "thief", "suicide",
  "stupid", "idiot", "dumb", "ugly", "hate", "damn", "hell",
];
const BLOCKLIST = new Set(BLOCKLIST_RAW.map(normaliseWord));

const ALLOWED_HI = /^[ऀ-ॣ०-ॿ\s।,?!]+$/; // Devanagari (no ॥) + basic punctuation
const ALLOWED_EN = /^[A-Za-z\s.,?!'’]+$/;
const DEVANAGARI_WORD = /^[ऀ-ॣ०-ॿ]+$/;
const LATIN_WORD = /^[A-Za-z][A-Za-z'’]*$/;

/** Practice words usable as story targets (right script), at most MAX_TARGET_WORDS. */
export function storyTargets(words: string[], language: ReadingLanguage): string[] {
  const re = language === "en" ? LATIN_WORD : DEVANAGARI_WORD;
  return words.filter((w) => re.test(w ?? "")).slice(0, MAX_TARGET_WORDS);
}

export function cleanStory(text: string, language: ReadingLanguage = "hi"): string {
  let t = cleanLlmText(text);
  if (language === "en") {
    t = t.replace(/\s+([.,?!])/g, "$1");
    return t.replace(/\s+/g, " ").trim();
  }
  t = t.replace(/\./g, "।").replace(/\|/g, "।");
  t = t.replace(/\s+([।,?!])/g, "$1");
  return t.replace(/\s+/g, " ").trim();
}

export function validateStory(text: string, grade: number, targets: string[], language: ReadingLanguage = "hi", level?: number | null): boolean {
  const allowed = language === "en" ? ALLOWED_EN : ALLOWED_HI;
  if (!text || !allowed.test(text)) return false;
  const tokens = tokenise(text);
  const [lo, hi] = wordRange(grade, level);
  if (tokens.length < lo || tokens.length > hi) return false;
  const keys = new Set(tokens.map(normaliseWord));
  for (const k of keys) if (BLOCKLIST.has(k)) return false;
  return targets.every((w) => keys.has(normaliseWord(w)));
}

export function storyPrompt(grade: number, targets: string[], language: ReadingLanguage = "hi", level?: number | null): string {
  const [lo, hi] = wordRange(grade, level);
  const aim = Math.floor((lo + hi) / 2);
  if (language === "en") {
    return (
      `Write a NEW, ORIGINAL, very simple English story for a Class ${grade} child in India ` +
      "who is learning English as a second language.\n" +
      `- Length: between ${lo} and ${hi} words (aim for ${aim}).\n` +
      (targets.length ? `- It MUST use each of these exact words at least once: ${targets.join(", ")}\n` : "") +
      "- English letters only. No numbers, no title, no quotes, no lists, no Hindi.\n" +
      "- Use only these punctuation marks: . , ? ! and apostrophes in words like it's\n" +
      "- Short sentences, everyday words, Indian names and settings (home, market, school, " +
      "farm, train, festival), a happy and kind story. Nothing scary or violent.\n" +
      "- Output only the story text."
    );
  }
  return (
    `Write a NEW, ORIGINAL, very simple Hindi story for a Class ${grade} child in India.\n` +
    `- Length: between ${lo} and ${hi} words (aim for ${aim}).\n` +
    (targets.length ? `- It MUST use each of these exact words at least once: ${targets.join(", ")}\n` : "") +
    "- Devanagari script only. No English, no numbers, no title, no quotes, no lists.\n" +
    "- Use only these punctuation marks: । , ? !\n" +
    "- Short sentences, everyday words, a happy and kind story about family, animals, " +
    "school, food or nature. Nothing scary or violent.\n" +
    "- Output only the story text."
  );
}
