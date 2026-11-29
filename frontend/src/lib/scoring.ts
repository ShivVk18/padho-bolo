// Deterministic oral-reading-fluency scorer (contracts/scoring-spec.md v3: Hindi + English, sound-alike matching).
// Mirrors backend/app/scoring.py exactly. No dependencies.
import type { Band, LongPause, ReadingLanguage, RecognisedWord, ScoreResult, WordResult, WordStatus } from "@contracts/types";

/** language -> grade -> [yellowFrom, greenFrom] (spec §8). */
export const BANDS: Readonly<Record<ReadingLanguage, Readonly<Record<number, readonly [number, number]>>>> = {
  hi: { 1: [25, 45], 2: [25, 45], 3: [25, 45] },
  en: { 1: [20, 40], 2: [30, 60], 3: [40, 80] },
};

const PAUSE_THRESHOLD_SEC = 3.0;
const MIN_EFFECTIVE_DURATION_SEC = 3.0;
const LOW_PROB_THRESHOLD = 0.5;
const MAX_DIFFICULT_WORDS = 5;

/** Punctuation replaced by a space (spec §2). Apostrophes are NOT here: "can't" is one word. */
const PUNCT_RE = /[।॥,.?!";:\-–—()[\]“”…]/g;
/** Apostrophe characters: removed from comparison keys, trimmed from token edges. */
const APOS_RE = /['’‘ʼ]/g;
const EDGE_APOS_RE = /^['’‘ʼ]+|['’‘ʼ]+$/g;

// Spec §1b — sound-alike key: speech recognisers confuse these Hindi sounds/spellings even for a
// perfect reader. Mirrors app.scoring.phonetic_key exactly.
const FLAP: [string, string][] = [
  ["\u0921\u093c", "र"],
  ["\u0922\u093c", "र"],
  ["\u095c", "र"],
  ["\u095d", "र"],
];
const DROP_RE = /[\u0902\u0903\u094d]/g; // anusvara, visarga, virama (halant)
/** A nasal + halant before a stop (क…भ) is the anusvara: सुन्दर ≈ सुंदर. */
const NASAL_CONJ_RE = /[ङञणनम]\u094d(?=[\u0915-\u092d])/g;
const PHONETIC_1: Record<string, string> = { ख: "क", घ: "ग", छ: "च", झ: "ज", ठ: "ट", ढ: "ड", थ: "त", ध: "द", फ: "प", भ: "ब" };
const PHONETIC_2: Record<string, string> = {
  ट: "त", ड: "द", ण: "न", श: "स", ष: "स", व: "ब",
  "ी": "ि", "ू": "ु", "ै": "े", "ौ": "ो",
  ई: "य", इ: "य", ए: "य", ऐ: "य", ऊ: "उ", औ: "ओ",
};

export function phoneticKey(s: string): string {
  let t = s.normalize("NFC");
  for (const [k, v] of FLAP) t = t.split(k).join(v);
  t = normaliseWord(t).replace(NASAL_CONJ_RE, "").replace(DROP_RE, "");
  const mapped = Array.from(t, (ch) => PHONETIC_1[ch] ?? ch).map((ch) => PHONETIC_2[ch] ?? ch);
  const out: string[] = [];
  for (const ch of mapped) if (out[out.length - 1] !== ch) out.push(ch);
  return out.join("");
}

/** Normalise a token for comparison (spec §1). */
export function normaliseWord(s: string): string {
  return s
    .normalize("NFC")
    .replace(/़/g, "")
    .replace(/ँ/g, "ं")
    .replace(/[‌‍]/g, "")
    .replace(APOS_RE, "")
    .toLowerCase();
}

/** Split text into word tokens, punctuation removed, edge apostrophes trimmed (spec §2). */
export function tokenise(text: string): string[] {
  return text
    .replace(PUNCT_RE, " ")
    .split(/\s+/)
    .map((t) => t.replace(EDGE_APOS_RE, ""))
    .filter((t) => t.length > 0);
}

function roundHalfUp(x: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.floor(x * f + 0.5) / f;
}

/** Levenshtein distance in Unicode code points. */
function charDistance(a: string, b: string): number {
  const A = Array.from(a);
  const B = Array.from(b);
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i, ...new Array<number>(B.length).fill(0)];
    for (let j = 1; j <= B.length; j++) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j - 1] + cost, prev[j] + 1, cur[j - 1] + 1);
    }
    prev = cur;
  }
  return prev[B.length];
}

export function bandFor(cwpm: number, grade = 2, language: string = "hi"): Band {
  const table = BANDS[language as ReadingLanguage] ?? BANDS.hi;
  const [lo, hi] = table[grade] ?? table[2];
  if (cwpm < lo) return "red";
  if (cwpm < hi) return "yellow";
  return "green";
}

type Op = { op: "diag" | "skip" | "ins"; i: number; j: number };

/** Word-level Levenshtein alignment; ops in forward order (spec §3). */
function align(e: string[], r: string[]): Op[] {
  const n = e.length;
  const m = r.length;
  const d: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = e[i - 1] === r[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j - 1] + cost, d[i - 1][j] + 1, d[i][j - 1] + 1);
    }
  }
  const ops: Op[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const cost = e[i - 1] === r[j - 1] ? 0 : 1;
      if (d[i][j] === d[i - 1][j - 1] + cost) {
        ops.push({ op: "diag", i: i - 1, j: j - 1 });
        i--;
        j--;
        continue;
      }
    }
    if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      ops.push({ op: "skip", i: i - 1, j: -1 });
      i--;
    } else {
      ops.push({ op: "ins", i: -1, j: j - 1 });
      j--;
    }
  }
  return ops.reverse();
}

interface Rec {
  heard: string;
  key: string;
  ph: string;
  start: number;
  end: number;
  prob: number | null;
}

export function score(
  expectedText: string,
  recognised: RecognisedWord[],
  opts: { grade?: number; durationOverrideSec?: number; language?: ReadingLanguage } = {},
): ScoreResult {
  const grade = opts.grade ?? 2;
  const language = opts.language ?? "hi";

  const expDisplay: string[] = [];
  const expKeys: string[] = [];
  const expPh: string[] = [];
  for (const tok of tokenise(expectedText)) {
    const key = normaliseWord(tok);
    if (key) {
      expDisplay.push(tok);
      expKeys.push(key);
      expPh.push(phoneticKey(tok) || key);
    }
  }

  const recs: Rec[] = [];
  for (const item of recognised) {
    for (const tok of tokenise(String(item.word ?? ""))) {
      recs.push({
        heard: tok,
        key: normaliseWord(tok),
        ph: phoneticKey(tok) || normaliseWord(tok),
        start: Number(item.start ?? 0),
        end: Number(item.end ?? 0),
        prob: item.prob == null ? null : Number(item.prob),
      });
    }
  }

  // Alignment compares sound-alike keys (spec §3).
  const ops = align(
    expPh,
    recs.map((r) => r.ph),
  );

  const wordResults: WordResult[] = new Array<WordResult>(expDisplay.length);
  const recToExp: (number | null)[] = new Array<number | null>(recs.length).fill(null);
  let insertions = 0;
  ops.forEach(({ op, i, j }, pos) => {
    if (op === "diag") {
      const rc = recs[j];
      const ek = expKeys[i];
      let status: WordStatus;
      if (ek === rc.key || expPh[i] === rc.ph) {
        status = rc.prob !== null && rc.prob < LOW_PROB_THRESHOLD ? "check" : "correct";
      } else if (Array.from(ek).length >= 3 && charDistance(ek, rc.key) <= 1) {
        status = "check";
      } else {
        status = "wrong";
      }
      wordResults[i] = { word: expDisplay[i], status, heard: rc.heard };
      recToExp[j] = i;
    } else if (op === "skip") {
      wordResults[i] = { word: expDisplay[i], status: "skipped" };
    } else {
      insertions++;
      let nxt: number | null = null;
      for (let p = pos + 1; p < ops.length; p++) {
        if (ops[p].op !== "ins") {
          nxt = ops[p].i;
          break;
        }
      }
      recToExp[j] = nxt;
    }
  });

  const correct = wordResults.filter((w) => w.status === "correct").length;
  const total = expDisplay.length;

  let durationRaw: number;
  if (opts.durationOverrideSec !== undefined && opts.durationOverrideSec !== null) {
    durationRaw = Number(opts.durationOverrideSec);
  } else if (recs.length > 0) {
    durationRaw = recs[recs.length - 1].end - recs[0].start;
  } else {
    durationRaw = 0;
  }
  const effective = Math.max(durationRaw, MIN_EFFECTIVE_DURATION_SEC);
  const cwpm = Math.floor(correct / (effective / 60) + 0.5);
  const accuracy = total ? roundHalfUp(correct / total, 3) : 0;

  const longPauses: LongPause[] = [];
  const pauseWords = new Set<string>();
  for (let j = 0; j < recs.length - 1; j++) {
    const gap = recs[j + 1].start - recs[j].end;
    if (gap > PAUSE_THRESHOLD_SEC) {
      const ei = recToExp[j + 1];
      if (ei === null) continue;
      longPauses.push({ before_word: expDisplay[ei], gap_sec: roundHalfUp(gap, 2) });
      pauseWords.add(expDisplay[ei]);
    }
  }

  const difficult: string[] = [];
  for (const w of wordResults) {
    if (w.status !== "correct" || pauseWords.has(w.word)) {
      if (!difficult.includes(w.word)) {
        difficult.push(w.word);
        if (difficult.length >= MAX_DIFFICULT_WORDS) break;
      }
    }
  }

  return {
    word_results: wordResults,
    insertions,
    correct,
    total,
    cwpm,
    accuracy,
    duration_sec: roundHalfUp(durationRaw, 2),
    long_pauses: longPauses,
    difficult_words: difficult,
    band: bandFor(cwpm, grade, language),
  };
}
