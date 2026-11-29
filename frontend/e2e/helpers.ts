// Shared E2E helpers. Talk to the backend directly (API_URL) for fast, deterministic setup.
import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const API_URL = `http://127.0.0.1:${process.env.E2E_BACKEND_PORT ?? 8104}/api`;

/** A tiny valid 16 kHz mono PCM WAV (2 s of a quiet tone). ASR_MOCK ignores the content; ffmpeg must decode it. */
export function wavBuffer(seconds = 2, rate = 16000): Buffer {
  const n = seconds * rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 440) * 3000), 44 + i * 2);
  return buf;
}

export interface Seeded {
  childId: number;
  attemptId: number;
}

export interface Parent {
  token: string;
  user: { id: number; name: string; login: string; created_at: string };
}

/** v4 accounts: register a brand-new parent through the API. */
export async function newParent(request: APIRequestContext, name = "ई2ई माँ"): Promise<Parent> {
  const login = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.org`;
  const r = await request.post(`${API_URL}/auth/register`, { data: { name, login, password: "e2e-password-1" } });
  expect(r.ok(), await r.text()).toBeTruthy();
  return (await r.json()) as Parent;
}

let shared: Promise<Parent> | null = null;
/** One parent shared by the specs in this worker (their children never collide with other parents'). */
export function parent(request: APIRequestContext): Promise<Parent> {
  shared ??= newParent(request, "टेस्ट माँ");
  return shared;
}

export async function authHeaders(request: APIRequestContext, who?: Parent): Promise<Record<string, string>> {
  return { Authorization: `Bearer ${(who ?? (await parent(request))).token}` };
}

export async function deleteAllChildren(request: APIRequestContext, who?: Parent): Promise<void> {
  const headers = await authHeaders(request, who);
  const res = await request.get(`${API_URL}/children`, { headers });
  for (const c of (await res.json()) as { id: number }[]) await request.delete(`${API_URL}/children/${c.id}`, { headers });
}

/** Creates a child (owned by the shared parent) and optionally one scored attempt through the real API (ASR_MOCK). */
export async function seedChild(request: APIRequestContext, name = "आरव", withAttempt = true, who?: Parent): Promise<Seeded> {
  const headers = await authHeaders(request, who);
  const c = await request.post(`${API_URL}/children`, { data: { name, grade: 2, avatar: "lion", reading_language: "hi" }, headers });
  expect(c.ok()).toBeTruthy();
  const child = (await c.json()) as { id: number };
  if (!withAttempt) return { childId: child.id, attemptId: 0 };
  const p = (await (await request.get(`${API_URL}/passages/next?child_id=${child.id}`, { headers })).json()) as { id: number };
  const r = await request.post(`${API_URL}/assess`, {
    headers,
    multipart: {
      child_id: String(child.id),
      passage_id: String(p.id),
      audio: { name: "reading.wav", mimeType: "audio/wav", buffer: wavBuffer() },
    },
  });
  expect(r.ok(), await r.text()).toBeTruthy();
  const a = (await r.json()) as { attempt_id: number };
  return { childId: child.id, attemptId: a.attempt_id };
}

/** Logged in as the shared parent (or `who`), consent given, the child selected — before the app loads. */
export async function givePrefs(page: Page, childId?: number, who?: Parent | null): Promise<void> {
  const session = who === null ? null : (who ?? (await parent(page.request)));
  await page.addInitScript(
    ([id, auth]) => {
      const prefs = { lang: "hi", rate: 1, consent: true, childId: id ? { server: id, local: id } : {} };
      window.localStorage.setItem("padho-bolo:prefs", JSON.stringify(prefs));
      if (auth) window.localStorage.setItem("padho-bolo:auth", auth);
    },
    [childId ?? 0, session ? JSON.stringify({ token: session.token, user: session.user }) : ""] as const,
  );
}

/** Makes every /api request fail, as if the backend were down. */
export async function killApi(page: Page): Promise<void> {
  await page.route("**/api/**", (route) => route.abort("connectionrefused"));
  await page.routeWebSocket(/\/api\/ws\//, (ws) => ws.close());
}

export function bottomNav(page: Page) {
  return page.getByTestId("bottom-nav");
}
