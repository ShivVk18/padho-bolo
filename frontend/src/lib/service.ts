// One interface, three engines: server (FastAPI + Whisper), local (browser fallback), demo.
import type {
  AssessResult,
  AttemptSummary,
  Child,
  ChildCreate,
  ChildUpdate,
  Passage,
  Progress,
  ReadingLanguage,
} from "@contracts/types";
import { api } from "./api";
import { getDb } from "./db";
import { feedbackEn, feedbackHi, weeklySummary } from "./feedback";
import { score } from "./scoring";
import type { ListenResult } from "./webspeech";
import { LOCAL_PASSAGES, pickLocalPassage } from "@/data/passages";
import { demoChild, demoPassage, demoProgress, demoResult } from "@/data/demo";

/** The language the child reads (children created before v2 default to Hindi). */
export function readingLangOf(child: Pick<Child, "reading_language"> | null | undefined): ReadingLanguage {
  return child?.reading_language === "en" ? "en" : "hi";
}

/** Fills v2 fields an older (v1) server or local row may lack. */
function withLang(c: Child): Child {
  return { ...c, reading_language: readingLangOf(c) };
}

export interface AssessInput {
  child: Child;
  passage: Passage;
  audio?: Blob;
  listen?: ListenResult;
}

export interface Backend {
  kind: "server" | "local" | "demo";
  listChildren(): Promise<Child[]>;
  createChild(c: ChildCreate): Promise<Child>;
  updateChild(id: number, patch: ChildUpdate): Promise<Child>;
  deleteChild(id: number): Promise<void>;
  nextPassage(child: Child): Promise<Passage>;
  /** v3: passage by id (for /read/:passageId). */
  getPassage(id: number | string): Promise<Passage>;
  /** v3: attempt by route id ("123" | "local-7" | "demo-1") for /result/:attemptId. */
  getAttempt(attemptId: string): Promise<AssessResult & { passage_text?: string }>;
  assess(input: AssessInput): Promise<AssessResult>;
  progress(child: Child): Promise<Progress>;
}

export const serverBackend: Backend = {
  kind: "server",
  listChildren: async () => (await api.listChildren()).map(withLang),
  createChild: async (c) => withLang(await api.createChild(c)),
  updateChild: async (id, patch) => withLang(await api.updateChild(id, patch)),
  deleteChild: async (id) => {
    await api.deleteChild(id);
  },
  nextPassage: async (child) => {
    const p = await api.nextPassage(child.id, readingLangOf(child));
    return { ...p, language: p.language ?? readingLangOf(child) };
  },
  getPassage: async (id) => {
    const p = await api.getPassage(Number(id));
    return { ...p, level: p.level ?? 1 };
  },
  getAttempt: async (attemptId) => api.getAttempt(Number(attemptId)),
  assess: async ({ child, passage, audio }) => {
    if (!audio) throw new Error("audio_missing");
    const r = await api.assess(audio, child.id, passage.id);
    const language = r.language ?? passage.language ?? "hi";
    return {
      ...r,
      language,
      feedback_text_en:
        r.feedback_text_en ?? feedbackEn({ name: child.name, result: r, changeVsLast: r.change_vs_last, readingLanguage: language }),
    };
  },
  progress: async (child) => {
    const language = readingLangOf(child);
    const p = await api.progress(child.id, language);
    return {
      ...p,
      language: p.language ?? language,
      weekly_summary_en: p.weekly_summary_en ?? weeklySummary("en", child.name, p.attempts),
    };
  },
};

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** Consecutive calendar days (local time) ending today or yesterday with ≥ 1 attempt. */
export function streakDays(isoDates: string[], today: Date = new Date()): number {
  const days = new Set(isoDates.map((s) => dayKey(new Date(s))));
  const cursor = new Date(today);
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(cursor))) {
    n++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

export const localBackend: Backend = {
  kind: "local",
  listChildren: async () => (await getDb().children.orderBy("id").toArray()).map(withLang),
  createChild: async (c) => {
    const child = {
      name: c.name.trim(),
      grade: c.grade,
      avatar: c.avatar,
      reading_language: c.reading_language ?? "hi",
      created_at: new Date().toISOString(),
    };
    const id = await getDb().children.add(child as Child);
    return { ...child, id: id as number };
  },
  updateChild: async (id, patch) => {
    const db = getDb();
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as ChildUpdate;
    if (clean.name) clean.name = clean.name.trim();
    await db.children.update(id, clean);
    const c = await db.children.get(id);
    if (!c) throw new Error("child_not_found");
    return withLang(c);
  },
  deleteChild: async (id) => {
    const db = getDb();
    await db.transaction("rw", db.children, db.attempts, async () => {
      await db.attempts.where("child_id").equals(id).delete();
      await db.children.delete(id);
    });
  },
  nextPassage: async (child) => {
    const language = readingLangOf(child);
    const mine = await getDb().attempts.where("child_id").equals(child.id).sortBy("started_at");
    const last = mine.filter((a) => (a.language ?? "hi") === language).pop();
    return pickLocalPassage(child.grade, last?.passage_id ?? null, Math.random, language);
  },
  getPassage: async (id) => {
    const p = LOCAL_PASSAGES.find((x) => String(x.id) === String(id));
    if (!p) throw new Error("passage_not_found");
    return p;
  },
  getAttempt: async (attemptId) => {
    const n = Number(String(attemptId).replace(/^local-/, ""));
    const a = await getDb().attempts.get(n);
    if (!a) throw new Error("attempt_not_found");
    const p = LOCAL_PASSAGES.find((x) => x.id === a.passage_id);
    return { ...a.result, attempt_id: a.id!, passage_text: p?.text };
  },
  assess: async ({ child, passage, listen }) => {
    const language: ReadingLanguage = passage.language ?? readingLangOf(child);
    const words = listen?.words ?? [];
    const s = score(passage.text, words, { grade: child.grade, durationOverrideSec: listen?.durationSec ?? 0, language });
    const db = getDb();
    const mine = await db.attempts.where("child_id").equals(child.id).sortBy("started_at");
    const prev = mine.filter((a) => (a.language ?? "hi") === language).pop();
    const changeVsLast = prev ? s.cwpm - prev.result.cwpm : null;
    const fb = { name: child.name, result: s, changeVsLast, readingLanguage: language };
    const result: Omit<AssessResult, "attempt_id"> = {
      ...s,
      language,
      transcript: words.map((w) => w.word).join(" "),
      change_vs_last: changeVsLast,
      feedback_text_hi: feedbackHi(fb),
      feedback_text_en: feedbackEn(fb),
      feedback_source: "template",
    };
    const id = await db.attempts.add({
      child_id: child.id,
      passage_id: passage.id,
      language,
      started_at: new Date().toISOString(),
      result,
    });
    return { ...result, attempt_id: id as number };
  },
  progress: async (child) => {
    const language = readingLangOf(child);
    const all = await getDb().attempts.where("child_id").equals(child.id).sortBy("started_at");
    const inLang = all.filter((a) => (a.language ?? "hi") === language);
    const attempts: AttemptSummary[] = inLang.slice(-7).map((a) => ({
      attempt_id: a.id!,
      started_at: a.started_at,
      language,
      cwpm: a.result.cwpm,
      accuracy: a.result.accuracy,
      band: a.result.band,
    }));
    return {
      language,
      attempts,
      weekly_summary_hi: weeklySummary("hi", child.name, attempts),
      weekly_summary_en: weeklySummary("en", child.name, attempts),
      // Streak counts practice in ANY language (contract).
      streak_days: streakDays(all.map((a) => a.started_at)),
      best_cwpm: inLang.reduce((m, a) => Math.max(m, a.result.cwpm), 0),
    };
  },
};

const demoDone: Record<ReadingLanguage, boolean> = { hi: false, en: false };
let demoLang: ReadingLanguage = "hi";
export const demoBackend: Backend = {
  kind: "demo",
  listChildren: async () => [demoChild(demoLang)],
  createChild: async () => demoChild(demoLang),
  updateChild: async (_id, patch) => {
    if (patch.reading_language) demoLang = patch.reading_language;
    return demoChild(demoLang);
  },
  deleteChild: async () => {
    demoDone.hi = false;
    demoDone.en = false;
  },
  nextPassage: async (child) => demoPassage(readingLangOf(child)),
  getPassage: async () => demoPassage(demoLang),
  getAttempt: async () => ({ ...demoResult(demoLang), passage_text: demoPassage(demoLang).text }),
  assess: async ({ child }) => {
    const language = readingLangOf(child);
    await new Promise((r) => setTimeout(r, 1800));
    demoDone[language] = true;
    return demoResult(language);
  },
  progress: async (child) => {
    const language = readingLangOf(child);
    return demoProgress(demoDone[language], language);
  },
};
