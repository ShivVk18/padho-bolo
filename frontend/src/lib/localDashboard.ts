// Parent dashboard + all-children overview computed on this device from the readings stored in
// IndexedDB (ported from the former FastAPI backend, app/dashboard.py). Deterministic: no LLM.
//
// Reading-health score (0..100, rounded half up):
//   40 · min(1, latest_cwpm / grade_target_low)   speed vs the class benchmark (capped)
// + 25 · accuracy_7d                              accuracy over the last 7 days (0..1)
// + 20 · trend                                    1 improving, 0.5 steady / not enough data, 0 declining
// + 15 · days_active_last_7 / 7                   consistency
// Bands: ≥ 70 strong, 40–69 growing, < 40 needs_support. No readings yet → 0, "growing".
import type { Band, Child, DashboardData, HealthStatus, Overview, OverviewChild, ReadingLanguage, Trend } from "@contracts/types";
import { getDb, type LocalAttempt } from "./db";
import { LOCAL_PASSAGES } from "@/data/passages";
import { levelInfo } from "./levels";
import { masteredWords } from "./mastery";
import { normaliseWord } from "./scoring";
import { streakDays } from "./streak";

const BENCHMARKS: Record<string, Record<number, [number, number]>> = {
  hi: { 1: [25, 45], 2: [45, 60], 3: [60, 75] },
  en: { 1: [20, 40], 2: [30, 60], 3: [40, 80] },
};
const TREND_DELTA = 2;
const CALENDAR_DAYS = 35;
const TREND_DAYS = 30;
const RECENT_N = 5;
const DIFFICULT_N = 8;
const PREVIEW_CHARS = 40;
const DAY = 864e5;

const round = (x: number) => Math.floor(x + 0.5);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const t = (a: LocalAttempt) => new Date(a.started_at).getTime();
const localDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function benchmark(language: string, grade: number): [number, number] {
  const table = BENCHMARKS[language] ?? BENCHMARKS.hi;
  return table[grade] ?? table[2];
}

export function trendFactor(avg7: number | null, avgPrev: number | null): number {
  if (avg7 === null || avgPrev === null) return 0.5;
  const diff = avg7 - avgPrev;
  return diff >= TREND_DELTA ? 1 : diff <= -TREND_DELTA ? 0 : 0.5;
}

export function healthScore(latestCwpm: number | null, targetLow: number, accuracy: number | null, trend: number, daysActive7: number): number {
  const speed = targetLow > 0 ? Math.min(1, (latestCwpm ?? 0) / targetLow) : 0;
  const acc = Math.max(0, Math.min(1, accuracy ?? 0));
  const consistency = Math.max(0, Math.min(7, daysActive7)) / 7;
  return Math.max(0, Math.min(100, round(40 * speed + 25 * acc + 20 * trend + 15 * consistency)));
}

export function healthStatus(score: number): HealthStatus {
  return score >= 70 ? "strong" : score >= 40 ? "growing" : "needs_support";
}

interface Core {
  all: LocalAttempt[];
  week: LocalAttempt[];
  last: LocalAttempt | null;
  avg7: number | null;
  avgPrev: number | null;
  acc7: number | null;
  daysActive: number;
  low: number;
  high: number;
  score: number;
  status: HealthStatus;
  change: number | null;
}

function core(all: LocalAttempt[], grade: number, language: string, now: number): Core {
  const week = all.filter((a) => t(a) > now - 7 * DAY && t(a) <= now);
  const prev = all.filter((a) => t(a) > now - 14 * DAY && t(a) <= now - 7 * DAY);
  const last = all.length ? all[all.length - 1] : null;
  const avg7 = avg(week.map((a) => a.result.cwpm));
  const avgPrev = avg(prev.map((a) => a.result.cwpm));
  const acc7 = avg(week.map((a) => a.result.accuracy));
  const daysActive = new Set(week.map((a) => localDay(t(a)))).size;
  const [low, high] = benchmark(language, grade);
  let score = 0;
  let status: HealthStatus = "growing";
  if (last) {
    score = healthScore(last.result.cwpm, low, acc7 ?? last.result.accuracy, trendFactor(avg7, avgPrev), daysActive);
    status = healthStatus(score);
  }
  const change = avg7 !== null && avgPrev !== null ? round(avg7) - round(avgPrev) : null;
  return { all, week, last, avg7, avgPrev, acc7, daysActive, low, high, score, status, change };
}

const STATUS_HI: Record<HealthStatus, string> = {
  strong: "{name} की पढ़ाई बहुत अच्छी चल रही है।",
  growing: "{name} की पढ़ाई अच्छी चल रही है और आगे बढ़ रही है।",
  needs_support: "{name} को थोड़ी और मदद चाहिए। रोज़ थोड़ा साथ में पढ़ें।",
};
const STATUS_EN: Record<HealthStatus, string> = {
  strong: "{name}'s reading is going really well.",
  growing: "{name}'s reading is going well and growing.",
  needs_support: "{name} needs a little more help. Read together a little every day.",
};

function summary(name: string, c: Core): [string, string] {
  if (!c.last) return [`${name} ने अभी कोई कहानी नहीं पढ़ी। आज पहली कहानी पढ़ें!`, `${name} has not read a story yet. Read the first story today!`];
  let hi = STATUS_HI[c.status].replace("{name}", name);
  let en = STATUS_EN[c.status].replace("{name}", name);
  if (c.change !== null && c.change > 0) {
    hi += ` इस हफ़्ते ${c.change} शब्द प्रति मिनट ज़्यादा।`;
    en += ` ${c.change} more words per minute this week.`;
  } else if (c.change !== null && c.change < 0) {
    hi += " रोज़ थोड़ा पढ़ने से रफ़्तार फिर बढ़ेगी।";
    en += " Reading a little every day will bring the speed back up.";
  } else if (c.change === 0) {
    hi += " इस हफ़्ते रफ़्तार एक जैसी रही।";
    en += " Speed stayed the same this week.";
  } else if (!c.week.length) {
    hi += " इस हफ़्ते फिर से पढ़ना शुरू करें।";
    en += " Start reading again this week.";
  }
  return [hi, en];
}

function nextSteps(c: Core, words: string[]): [[string, string], [string, string]] {
  if (!c.last)
    return [
      ["पहली कहानी पढ़ें — बस एक मिनट लगेगा।", "बच्चे के पास बैठें और हर कोशिश पर शाबाशी दें।"],
      ["Read the first story — it takes just one minute.", "Sit with your child and praise every try."],
    ];
  const quoted = words.slice(0, 2).map((w) => `'${w}'`).join(", ");
  const first: [string, string] = words.length
    ? [`${quoted} शब्दों का अभ्यास करें।`, `Practise the words ${quoted}.`]
    : ["रोज़ एक नई कहानी पढ़ें।", "Read a new story every day."];
  const acc = c.acc7 ?? c.last.result.accuracy;
  const second: [string, string] =
    c.daysActive < 4
      ? ["हर दिन 5 मिनट साथ बैठकर पढ़ें।", "Read together for 5 minutes every day."]
      : acc < 0.9
        ? ["धीरे-धीरे, हर शब्द ध्यान से पढ़ें।", "Read slowly and carefully, word by word."]
        : c.last.result.cwpm < c.low
          ? ["एक ही कहानी दो बार पढ़ें, रफ़्तार बढ़ेगी।", "Read the same story twice to build speed."]
          : ["थोड़ी लंबी कहानी आज़माएँ।", "Try a slightly longer story."];
  return [
    [first[0], second[0]],
    [first[1], second[1]],
  ];
}

function difficultWords(all: LocalAttempt[], mastered: Set<string>) {
  const stats = new Map<string, { word: string; times: number; lastSeen: number }>();
  for (const a of all)
    for (const wr of a.result.word_results ?? []) {
      if (wr.status !== "wrong" && wr.status !== "skipped" && wr.status !== "check") continue;
      const k = normaliseWord(wr.word);
      const s = stats.get(k) ?? { word: wr.word, times: 0, lastSeen: 0 };
      s.times++;
      s.lastSeen = Math.max(s.lastSeen, t(a));
      stats.set(k, s);
    }
  return [...stats.entries()]
    .sort(([, x], [, y]) => y.times - x.times || y.lastSeen - x.lastSeen || x.word.localeCompare(y.word))
    .slice(0, DIFFICULT_N)
    .map(([k, s]) => ({ word: s.word, times: s.times, mastered: mastered.has(k) }));
}

async function attemptsOf(childId: number, language: ReadingLanguage): Promise<LocalAttempt[]> {
  const rows = await getDb().attempts.where("child_id").equals(childId).toArray();
  return rows.filter((a) => (a.language ?? "hi") === language).sort((x, y) => t(x) - t(y) || (x.id ?? 0) - (y.id ?? 0));
}

function preview(text: string): string {
  const s = text.split(/\s+/).join(" ").trim();
  return s.length <= PREVIEW_CHARS ? s : s.slice(0, PREVIEW_CHARS).trimEnd() + "…";
}

/** DashboardData (contracts/types.ts) for one child, from this device's readings. */
export async function localDashboard(child: Child, language: ReadingLanguage, nowMs: number = Date.now()): Promise<DashboardData> {
  const all = await attemptsOf(child.id, language);
  const c = core(all, child.grade, language, nowMs);
  const info = levelInfo(all.map((a) => ({ band: a.result.band, accuracy: a.result.accuracy })), child.grade, language);
  const mastered = new Set(masteredWords(child.id, language));
  const difficult = difficultWords(all, mastered);
  const [summaryHi, summaryEn] = summary(child.name, c);
  const [stepsHi, stepsEn] = nextSteps(c, difficult.filter((d) => !d.mastered).map((d) => d.word));
  const errorMix = { wrong: 0, skipped: 0, check: 0, long_pauses: 0 };
  for (const a of c.week) {
    for (const wr of a.result.word_results ?? []) if (wr.status === "wrong" || wr.status === "skipped" || wr.status === "check") errorMix[wr.status]++;
    errorMix.long_pauses += (a.result.long_pauses ?? []).length;
  }
  const perDay = new Map<string, number>();
  for (const a of all) if (t(a) > nowMs - (CALENDAR_DAYS + 1) * DAY && t(a) <= nowMs) perDay.set(localDay(t(a)), (perDay.get(localDay(t(a))) ?? 0) + 1);
  const calendar = Array.from({ length: CALENDAR_DAYS }, (_, i) => {
    const d = new Date(nowMs);
    d.setDate(d.getDate() - (CALENDAR_DAYS - 1 - i));
    const key = localDay(d.getTime());
    return { date: key, attempts: perDay.get(key) ?? 0 };
  });
  const trendRows = all.filter((a) => t(a) > nowMs - TREND_DAYS * DAY && t(a) <= nowMs);
  const recent = all.slice(-RECENT_N).reverse();
  const passages = new Map((await getDb().passages.toArray()).map((p) => [p.id, p.text]));
  for (const p of LOCAL_PASSAGES) passages.set(p.id, p.text);
  return {
    language,
    child: {
      id: child.id,
      name: child.name,
      grade: child.grade,
      avatar: child.avatar,
      level: info.level,
      progress_to_next: info.progress_to_next,
    },
    reading_health: { status: c.status, score: c.score, summary_hi: summaryHi, summary_en: summaryEn },
    kpis: {
      latest_cwpm: c.last ? c.last.result.cwpm : null,
      avg_cwpm_7d: c.avg7 !== null ? round(c.avg7) : null,
      change_vs_prev_7d: c.change,
      accuracy_7d: c.acc7 !== null ? Math.round(c.acc7 * 1000) / 1000 : null,
      streak_days: streakDays(all.map((a) => a.started_at), new Date(nowMs)),
      total_attempts: all.length,
      minutes_read_7d: Math.round((c.week.reduce((n, a) => n + (a.duration_sec ?? 0), 0) / 60) * 10) / 10,
      words_mastered: mastered.size,
    },
    cwpm_trend: trendRows.map((a) => ({ date: a.started_at, cwpm: a.result.cwpm, band: a.result.band as Band })),
    accuracy_trend: trendRows.map((a) => ({ date: a.started_at, accuracy: a.result.accuracy })),
    benchmark: {
      grade_target_low: c.low,
      grade_target_high: c.high,
      label_hi: `कक्षा ${child.grade} का लक्ष्य: ${c.low}–${c.high} शब्द प्रति मिनट`,
      label_en: `Class ${child.grade} goal: ${c.low}–${c.high} words per minute`,
    },
    difficult_words: difficult,
    error_mix: errorMix,
    activity_calendar: calendar,
    recent_attempts: recent.map((a) => ({
      attempt_id: a.id!,
      date: a.started_at,
      passage_preview: preview(a.passage_text ?? passages.get(a.passage_id) ?? ""),
      cwpm: a.result.cwpm,
      accuracy: a.result.accuracy,
      band: a.result.band as Band,
    })),
    next_steps_hi: stepsHi,
    next_steps_en: stepsEn,
  };
}

function overviewTrend(c: Core): Trend {
  let diff: number;
  if (c.avg7 !== null && c.avgPrev !== null) diff = c.avg7 - c.avgPrev;
  else if (c.all.length >= 2) diff = c.all[c.all.length - 1].result.cwpm - c.all[c.all.length - 2].result.cwpm;
  else return "none";
  return diff >= TREND_DELTA ? "up" : diff <= -TREND_DELTA ? "down" : "steady";
}

/** Overview (contracts/types.ts): every child on this device, each in their own reading language. */
export async function localOverview(children: Child[], nowMs: number = Date.now()): Promise<Overview> {
  const out: OverviewChild[] = [];
  for (const child of children) {
    const language: ReadingLanguage = child.reading_language === "en" ? "en" : "hi";
    const all = await attemptsOf(child.id, language);
    const c = core(all, child.grade, language, nowMs);
    out.push({
      id: child.id,
      name: child.name,
      grade: child.grade,
      avatar: child.avatar,
      reading_language: language,
      level: levelInfo(all.map((a) => ({ band: a.result.band, accuracy: a.result.accuracy })), child.grade, language).level,
      last_cwpm: c.last ? c.last.result.cwpm : null,
      trend: overviewTrend(c),
      health_status: c.last ? c.status : null,
      health_score: c.last ? c.score : null,
      total_attempts: all.length,
      last_active: c.last ? c.last.started_at : null,
    });
  }
  return { children: out };
}
