// One interface, three engines: server (FastAPI + Whisper), local (browser fallback), demo.
import type { AssessResult, AttemptSummary, Child, ChildCreate, Passage, Progress } from "@contracts/types";
import { api } from "./api";
import { getDb } from "./db";
import { feedbackHi, weeklySummary } from "./feedback";
import { score } from "./scoring";
import type { ListenResult } from "./webspeech";
import { pickLocalPassage } from "@/data/passages";
import { DEMO_CHILD, DEMO_PASSAGE, demoProgress, demoResult } from "@/data/demo";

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
  deleteChild(id: number): Promise<void>;
  nextPassage(child: Child): Promise<Passage>;
  assess(input: AssessInput): Promise<AssessResult>;
  progress(child: Child): Promise<Progress>;
}

export const serverBackend: Backend = {
  kind: "server",
  listChildren: () => api.listChildren(),
  createChild: (c) => api.createChild(c),
  deleteChild: async (id) => {
    await api.deleteChild(id);
  },
  nextPassage: (child) => api.nextPassage(child.id),
  assess: ({ child, passage, audio }) => {
    if (!audio) return Promise.reject(new Error("audio_missing"));
    return api.assess(audio, child.id, passage.id);
  },
  progress: (child) => api.progress(child.id),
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
  listChildren: () => getDb().children.orderBy("id").toArray(),
  createChild: async (c) => {
    const child = { name: c.name.trim(), grade: c.grade, avatar: c.avatar, created_at: new Date().toISOString() };
    const id = await getDb().children.add(child as Child);
    return { ...child, id: id as number };
  },
  deleteChild: async (id) => {
    const db = getDb();
    await db.transaction("rw", db.children, db.attempts, async () => {
      await db.attempts.where("child_id").equals(id).delete();
      await db.children.delete(id);
    });
  },
  nextPassage: async (child) => {
    const last = await getDb().attempts.where("child_id").equals(child.id).last();
    return pickLocalPassage(child.grade, last?.passage_id ?? null);
  },
  assess: async ({ child, passage, listen }) => {
    const words = listen?.words ?? [];
    const s = score(passage.text, words, { grade: child.grade, durationOverrideSec: listen?.durationSec ?? 0 });
    const db = getDb();
    const prev = await db.attempts.where("child_id").equals(child.id).last();
    const changeVsLast = prev ? s.cwpm - prev.result.cwpm : null;
    const result: Omit<AssessResult, "attempt_id"> = {
      ...s,
      transcript: words.map((w) => w.word).join(" "),
      change_vs_last: changeVsLast,
      feedback_text_hi: feedbackHi({ name: child.name, result: s, changeVsLast }),
      feedback_source: "template",
    };
    const id = await db.attempts.add({
      child_id: child.id,
      passage_id: passage.id,
      started_at: new Date().toISOString(),
      result,
    });
    return { ...result, attempt_id: id as number };
  },
  progress: async (child) => {
    const all = await getDb().attempts.where("child_id").equals(child.id).sortBy("started_at");
    const attempts: AttemptSummary[] = all.slice(-7).map((a) => ({
      attempt_id: a.id!,
      started_at: a.started_at,
      cwpm: a.result.cwpm,
      accuracy: a.result.accuracy,
      band: a.result.band,
    }));
    return {
      attempts,
      weekly_summary_hi: weeklySummary("hi", child.name, attempts),
      streak_days: streakDays(all.map((a) => a.started_at)),
      best_cwpm: all.reduce((m, a) => Math.max(m, a.result.cwpm), 0),
    };
  },
};

let demoDone = false;
export const demoBackend: Backend = {
  kind: "demo",
  listChildren: async () => [DEMO_CHILD],
  createChild: async () => DEMO_CHILD,
  deleteChild: async () => {
    demoDone = false;
  },
  nextPassage: async () => DEMO_PASSAGE,
  assess: async () => {
    await new Promise((r) => setTimeout(r, 1800));
    demoDone = true;
    return demoResult();
  },
  progress: async () => demoProgress(demoDone),
};
