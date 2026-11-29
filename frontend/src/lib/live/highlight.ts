// Live highlight state — ONE pure reducer for every live source:
//   WS partials (server alignment), Web Speech interim results (aligned here, same
//   rules as backend/app/live_align.py) and the scripted demo.
// Live statuses only guide the reader; the score always comes from the final pass.
import type { LiveWordStatus } from "@contracts/types";
import { phoneticKey, tokenise } from "@/lib/scoring";

export const MAX_BACKWARD = 2;

export interface HighlightState {
  statuses: LiveWordStatus[];
  /** index of the word the child should read next (0..total) */
  current: number;
}

export type HighlightAction =
  | { type: "reset"; total: number }
  /** server partial (already aligned) */
  | { type: "partial"; words: { index: number; status: LiveWordStatus }[]; current_index: number }
  /** recognised text so far (Web Speech): aligned against the expected keys locally */
  | { type: "heard"; expected: string[]; heard: string[] }
  /** demo script: one word read with a status */
  | { type: "mark"; index: number; status: LiveWordStatus };

export function initialHighlight(total: number): HighlightState {
  return { statuses: Array<LiveWordStatus>(total).fill("pending"), current: 0 };
}

function charDistance(a: string, b: string): number {
  const A = Array.from(a);
  const B = Array.from(b);
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i, ...new Array<number>(B.length).fill(0)];
    for (let j = 1; j <= B.length; j++) {
      cur[j] = Math.min(prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1), prev[j] + 1, cur[j - 1] + 1);
    }
    prev = cur;
  }
  return prev[B.length];
}

const similar = (a: string, b: string) => a === b || (Array.from(a).length >= 3 && charDistance(a, b) <= 1);

/** Expected comparison keys, index-aligned with tokenise(text). */
export function expectedKeys(text: string): string[] {
  return tokenise(text).map((t) => phoneticKey(t) || "\u0000");
}

/** Sound-alike keys of recognised text (spec §1b — same matching as the final score). */
export function heardKeys(text: string): string[] {
  return tokenise(text)
    .map(phoneticKey)
    .filter((k) => k.length > 0);
}

/**
 * Semi-global (prefix) alignment: `heard` covers a prefix of `expected`; the unread rest is free.
 * Mirrors app.live_align.align_prefix. null = pending.
 */
export function alignPrefix(expected: string[], heard: string[]): (LiveWordStatus | null)[] {
  const n = expected.length;
  const m = heard.length;
  if (n === 0) return [];
  if (m === 0) return Array<null>(n).fill(null);
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => {
    const row = new Array<number>(m + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const sub = similar(expected[i - 1], heard[j - 1]) ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j - 1] + sub, d[i - 1][j] + 1, d[i][j - 1] + 1);
    }
  }
  let bestI = 0;
  for (let i = 1; i <= n; i++) if (d[i][m] < d[bestI][m]) bestI = i;
  const out: (LiveWordStatus | null)[] = Array<null>(n).fill(null);
  let i = bestI;
  let j = m;
  while (i > 0 && j > 0) {
    const sub = similar(expected[i - 1], heard[j - 1]) ? 0 : 1;
    if (d[i][j] === d[i - 1][j - 1] + sub) {
      out[i - 1] = sub === 0 ? "correct" : "wrong";
      i--;
      j--;
    } else if (d[i][j] === d[i - 1][j] + 1) {
      out[i - 1] = "wrong";
      i--;
    } else {
      j--;
    }
  }
  while (i > 0) out[--i] = "wrong";
  return out;
}

/** Apply new raw statuses with the shared rules: no backward jump > 2, sticky "correct". */
function applyRaw(state: HighlightState, raw: (LiveWordStatus | null)[], furthest: number): HighlightState {
  const current = Math.max(furthest, state.current - MAX_BACKWARD);
  const statuses = state.statuses.map((prev, i): LiveWordStatus => {
    const s = raw[i] ?? null;
    if (i >= current) return "pending";
    if (s === null || s === "pending") return prev;
    if (prev === "correct" && s === "wrong") return "correct";
    return s;
  });
  if (current === state.current && statuses.every((s, i) => s === state.statuses[i])) return state;
  return { statuses, current };
}

export function highlightReducer(state: HighlightState, action: HighlightAction): HighlightState {
  switch (action.type) {
    case "reset":
      return initialHighlight(action.total);
    case "partial": {
      const raw: (LiveWordStatus | null)[] = Array<null>(state.statuses.length).fill(null);
      for (const w of action.words) if (w.index >= 0 && w.index < raw.length) raw[w.index] = w.status;
      const current = Math.max(0, Math.min(state.statuses.length, action.current_index));
      return applyRaw(state, raw, current);
    }
    case "heard": {
      const raw = alignPrefix(action.expected, action.heard);
      let furthest = 0;
      raw.forEach((s, i) => {
        if (s !== null) furthest = i + 1;
      });
      return applyRaw(state, raw, furthest);
    }
    case "mark": {
      if (action.index < 0 || action.index >= state.statuses.length) return state;
      const statuses = state.statuses.slice();
      statuses[action.index] = action.status;
      return { statuses, current: Math.max(state.current, action.index + 1) };
    }
  }
}

/** Display chunks of the passage (whitespace-separated, punctuation kept) mapped to token indices. */
export interface DisplayChunk {
  text: string;
  /** token index of this chunk (first token if it holds several), or -1 for punctuation only */
  index: number;
}

export function displayChunks(text: string): DisplayChunk[] {
  const out: DisplayChunk[] = [];
  let next = 0;
  for (const part of text.split(/\s+/).filter(Boolean)) {
    const n = tokenise(part).length;
    out.push({ text: part, index: n > 0 ? next : -1 });
    next += n;
  }
  return out;
}
