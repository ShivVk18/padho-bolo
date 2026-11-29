// Read → Checking handoff (contracts/ownership.md "Live session → result"). Module memory only:
// the WebSocket / upload keeps running across the route change; a page refresh loses it
// (Checking then goes home).
import type { AssessResult } from "@contracts/types";

export interface SessionOutcome {
  /** route id for /result/:attemptId — "123" | "local-7" | "demo-1" */
  routeId: string;
  result: AssessResult;
}

export interface PendingSession {
  id: string;
  childId: number;
  passageId: number | string;
  promise: Promise<SessionOutcome>;
  /** re-run the same check (e.g. the upload failed on the network); absent → read again */
  retry?: () => Promise<SessionOutcome>;
  createdAt: number;
}

const sessions = new Map<string, PendingSession>();

export function registerSession(s: Omit<PendingSession, "createdAt">): PendingSession {
  const full = { ...s, createdAt: Date.now() };
  full.promise.catch(() => {}); // Checking handles the error; avoid unhandled-rejection noise
  sessions.set(s.id, full);
  return full;
}

export function getSession(id: string | undefined): PendingSession | undefined {
  return id ? sessions.get(id) : undefined;
}

/** Replace the pending promise (retry). */
export function retrySession(id: string): PendingSession | undefined {
  const s = sessions.get(id);
  if (!s?.retry) return undefined;
  const next = { ...s, promise: s.retry() };
  next.promise.catch(() => {});
  sessions.set(id, next);
  return next;
}

export function clearSession(id: string): void {
  sessions.delete(id);
}

export function _resetSessionsForTests(): void {
  sessions.clear();
}
