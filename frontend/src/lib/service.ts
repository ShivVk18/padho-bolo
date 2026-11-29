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
import { api, ApiClientError } from "./api";
import { getDb } from "./db";
import { feedbackEn, weeklySummary } from "./feedback";
import type { ListenResult } from "./webspeech";
import { LOCAL_PASSAGES, pickLocalPassage } from "@/data/passages";
import { cachedLevel } from "./levelCache";
import { DEMO_CHECK_MS, demoChild, demoPassage, demoProgress, demoResult } from "@/data/demo";
import { assessLocally } from "./live/offline";
import { loadChildrenCache, saveChildrenCache } from "./prefs";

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
  /** idempotency key (WS → upload fallback, offline sync) */
  clientAttemptId?: string;
  /** links an upload to the live session it replaced */
  liveSessionId?: string;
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

/** Route ids: "123" server, "local-7" IndexedDB, "demo-1" bundled demo (contracts/routes.md). */
export function attemptEngine(attemptId: string): Backend["kind"] {
  if (String(attemptId).startsWith("local-")) return "local";
  if (String(attemptId).startsWith("demo-")) return "demo";
  return "server";
}

/** Local ids for children created offline once server children are known (avoids id clashes). */
export const LOCAL_CHILD_ID_BASE = 1_000_000;

function cacheUpsert(c: Child): void {
  const list = loadChildrenCache();
  const i = list.findIndex((k) => k.id === c.id);
  if (i >= 0) list[i] = c;
  else list.push(c);
  saveChildrenCache(list.sort((a, b) => a.id - b.id));
}

function cacheRemove(id: number): void {
  saveChildrenCache(loadChildrenCache().filter((k) => k.id !== id));
}

export const serverBackend: Backend = {
  kind: "server",
  listChildren: async () => {
    const list = (await api.listChildren()).map(withLang);
    saveChildrenCache(list);
    return list;
  },
  createChild: async (c) => {
    const child = withLang(await api.createChild(c));
    cacheUpsert(child);
    return child;
  },
  updateChild: async (id, patch) => {
    const child = withLang(await api.updateChild(id, patch));
    cacheUpsert(child);
    return child;
  },
  deleteChild: async (id) => {
    await api.deleteChild(id);
    cacheRemove(id);
  },
  nextPassage: async (child) => {
    const p = await api.nextPassage(child.id, readingLangOf(child));
    return { ...p, language: p.language ?? readingLangOf(child) };
  },
  getPassage: async (id) => {
    const p = await api.getPassage(Number(id));
    return { ...p, level: p.level ?? 1 };
  },
  getAttempt: async (attemptId) => {
    const engine = attemptEngine(attemptId);
    if (engine === "local") return localBackend.getAttempt(attemptId);
    if (engine === "demo") return demoBackend.getAttempt(attemptId);
    return api.getAttempt(Number(attemptId));
  },
  // A2: upload path (WS fallback). Idempotent on client_attempt_id (contracts/api.md v3).
  assess: async (input) => {
    const { child, passage, audio, clientAttemptId, liveSessionId } = input;
    if (!audio) throw new Error("audio_missing");
    const r = await api.assess(audio, child.id, passage.id, { clientAttemptId, liveSessionId });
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
  // Offline: the cached server children keep their ids (ownership.md "Offline fallback"). Dexie
  // children are shown only if no server child was ever known, plus any made offline since then.
  listChildren: async () => {
    const cached = loadChildrenCache().map(withLang);
    const mine = (await getDb().children.orderBy("id").toArray()).map(withLang);
    if (cached.length === 0) return mine;
    const ids = new Set(cached.map((k) => k.id));
    return [...cached, ...mine.filter((k) => k.id >= LOCAL_CHILD_ID_BASE && !ids.has(k.id))];
  },
  createChild: async (c) => {
    const child = {
      name: c.name.trim(),
      grade: c.grade,
      avatar: c.avatar,
      reading_language: c.reading_language ?? "hi",
      created_at: new Date().toISOString(),
    };
    const db = getDb();
    if (loadChildrenCache().length > 0) {
      const last = await db.children.orderBy("id").last();
      const id = Math.max(LOCAL_CHILD_ID_BASE, (last?.id ?? 0) + 1);
      await db.children.add({ ...child, id } as Child);
      return { ...child, id };
    }
    const id = await db.children.add(child as Child);
    return { ...child, id: id as number };
  },
  updateChild: async (id, patch) => {
    const db = getDb();
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as ChildUpdate;
    if (clean.name) clean.name = clean.name.trim();
    const cached = loadChildrenCache().find((k) => k.id === id);
    if (cached) {
      const next = withLang({ ...cached, ...clean });
      cacheUpsert(next);
      return next;
    }
    await db.children.update(id, clean);
    const c = await db.children.get(id);
    if (!c) throw new Error("child_not_found");
    return withLang(c);
  },
  deleteChild: async (id) => {
    const db = getDb();
    cacheRemove(id);
    await db.transaction("rw", db.children, db.attempts, async () => {
      await db.attempts.where("child_id").equals(id).delete();
      await db.children.delete(id);
    });
  },
  nextPassage: async (child) => {
    const language = readingLangOf(child);
    const mine = await getDb().attempts.where("child_id").equals(child.id).sortBy("started_at");
    const last = mine.filter((a) => (a.language ?? "hi") === language).pop();
    return pickLocalPassage(child.grade, last?.passage_id ?? null, Math.random, language, cachedLevel(child.id, language));
  },
  getPassage: async (id) => {
    const p = LOCAL_PASSAGES.find((x) => String(x.id) === String(id));
    if (!p) throw new Error("passage_not_found");
    return p;
  },
  getAttempt: async (attemptId) => {
    const engine = attemptEngine(attemptId);
    if (engine === "demo") return demoBackend.getAttempt(attemptId);
    // A server attempt cannot be read while offline: report it like an unreachable server.
    if (engine === "server") throw new ApiClientError(0, "network", "सर्वर से बात नहीं हो पा रही।", "Could not reach the server.");
    const n = Number(String(attemptId).replace(/^local-/, ""));
    const a = await getDb().attempts.get(n);
    if (!a) throw new Error("attempt_not_found");
    const p = LOCAL_PASSAGES.find((x) => x.id === a.passage_id);
    const own = (a as { passage_text?: string }).passage_text;
    return {
      ...a.result,
      attempt_id: a.id!,
      child_id: a.child_id,
      passage_id: a.passage_id,
      started_at: a.started_at,
      passage_text: own ?? p?.text,
    };
  },
  // A2: Web Speech + client scoring, stored in Dexie with pending-sync fields (lib/live/offline.ts).
  assess: async (input) => {
    const { child, passage, listen, clientAttemptId } = input;
    return assessLocally({ child, passage, listen, clientAttemptId });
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
  // A2: bundled demo result (route id "demo-1"); the Read screen already showed scripted highlighting.
  assess: async ({ child }) => {
    const language = readingLangOf(child);
    await new Promise((r) => setTimeout(r, DEMO_CHECK_MS));
    demoDone[language] = true;
    return demoResult(language);
  },
  progress: async (child) => {
    const language = readingLangOf(child);
    return demoProgress(demoDone[language], language);
  },
};
