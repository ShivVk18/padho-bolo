// Typed client for the Padho Bolo backend (contracts/api.md).
import type {
  ApiError,
  AssessResult,
  AttemptDetail,
  AttemptImport,
  AuthResponse,
  User,
  Child,
  ChildCreate,
  ChildUpdate,
  DashboardData,
  Health,
  LevelInfo,
  Overview,
  Passage,
  PracticeList,
  PracticeResult,
  Progress,
  ReadingLanguage,
} from "@contracts/types";

import { authToken, useAuth } from "./auth";

/**
 * Backend base URL from NEXT_PUBLIC_API_URL (build time):
 *   unset / ""                 → no backend: Browser mode (Web Speech / in-browser Whisper + IndexedDB)
 *   "/"                        → same origin (`/api`, e.g. Next.js rewrites to FastAPI in one container)
 *   "http://localhost:8000"    → that server's `/api` (a trailing `/api` is accepted too)
 */
export function apiBaseFrom(raw: string | undefined): string {
  const v = (raw ?? "").trim().replace(/\/+$/, "");
  if (raw !== undefined && raw.trim() === "/") return "/api";
  if (!v) return "";
  return /\/api$/.test(v) ? v : `${v}/api`;
}

export const API_BASE: string = apiBaseFrom(process.env.NEXT_PUBLIC_API_URL);

/** false → Browser mode only (no health polling, no requests to a server). */
export const HAS_BACKEND = API_BASE !== "";

/** Error thrown for any failed request. `status` 0 means the backend was unreachable / timed out. */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly message_hi: string;
  readonly message_en: string;

  constructor(status: number, code: string, message_hi: string, message_en: string) {
    super(message_en);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.message_hi = message_hi;
    this.message_en = message_en;
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }
}

const NETWORK_HI = "सर्वर से बात नहीं हो पा रही।";
const NETWORK_EN = "Could not reach the server.";

function isApiError(x: unknown): x is ApiError {
  if (!x || typeof x !== "object") return false;
  const e = (x as { error?: unknown }).error;
  return !!e && typeof e === "object" && typeof (e as { code?: unknown }).code === "string";
}

export interface RequestOptions {
  method?: string;
  body?: BodyInit | null;
  json?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  // Browser mode (no NEXT_PUBLIC_API_URL): there is no server — never hit the frontend origin.
  if (!HAS_BACKEND) throw new ApiClientError(0, "no_backend", NETWORK_HI, NETWORK_EN);
  const controller = new AbortController();
  const timeoutMs = opts.timeoutMs ?? 15000;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onOuterAbort = () => controller.abort();
  opts.signal?.addEventListener("abort", onOuterAbort);

  const headers: Record<string, string> = { Accept: "application/json" };
  const token = authToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body = opts.body ?? null;
  if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: opts.method ?? "GET",
      headers,
      body,
      signal: controller.signal,
    });
  } catch {
    throw new ApiClientError(
      0,
      timedOut ? "timeout" : "network",
      NETWORK_HI,
      timedOut ? "The server took too long to answer." : NETWORK_EN,
    );
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", onOuterAbort);
  }

  let data: unknown = null;
  const text = await res.text().catch(() => "");
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    if (isApiError(data)) {
      const e = data.error;
      // The session ended (expired / logged out elsewhere): forget it; the route guard sends you to /login.
      // Even without a token (e.g. a page from before accounts existed) the guards must send you to /login.
      if (res.status === 401 && e.code === "auth_required") useAuth.getState().markRequired();
      throw new ApiClientError(res.status, e.code, e.message_hi ?? "", e.message_en ?? "");
    }
    throw new ApiClientError(res.status, "http_" + res.status, "कुछ गड़बड़ हो गई।", `Request failed (${res.status}).`);
  }
  if (data === null) {
    // A proxy (e.g. static host) may answer HTML for /api — treat as unreachable backend.
    throw new ApiClientError(0, "bad_response", NETWORK_HI, NETWORK_EN);
  }
  return data as T;
}

function extFor(mime: string): string {
  if (mime.includes("webm")) return "webm";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac")) return "m4a";
  if (mime.includes("wav")) return "wav";
  return "webm";
}

function langQ(language?: ReadingLanguage, first = true): string {
  return language ? `${first ? "?" : "&"}language=${language}` : "";
}

/** ws(s) URL for a path under the API base (contracts/ws-protocol.md "URL"). */
export function wsUrl(path: string, base: string = API_BASE, loc: Pick<Location, "protocol" | "host"> = window.location): string {
  if (/^https?:\/\//.test(base)) return base.replace(/^http/, "ws") + path;
  return `${loc.protocol === "https:" ? "wss" : "ws"}://${loc.host}${base}${path}`;
}

export const api = {
  register: (body: { name: string; login: string; password: string }) =>
    request<AuthResponse>("/auth/register", { method: "POST", json: body }),
  login: (body: { login: string; password: string }) => request<AuthResponse>("/auth/login", { method: "POST", json: body }),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  me: () => request<User>("/auth/me"),
  storyPrompt: (childId: number) =>
    request<{ language: ReadingLanguage; level: number; targets: string[]; min_words: number; max_words: number; system: string; prompt: string }>(
      `/passages/story-prompt?child_id=${childId}`,
    ),
  saveGenerated: (body: { child_id: number; text: string; targets: string[] }) =>
    request<Passage>("/passages/generated", { method: "POST", json: body }),
  health: (signal?: AbortSignal) => request<Health>("/health", { timeoutMs: 4000, signal }),
  listChildren: () => request<Child[]>("/children"),
  createChild: (c: ChildCreate) => request<Child>("/children", { method: "POST", json: c }),
  updateChild: (id: number, patch: ChildUpdate) => request<Child>(`/children/${id}`, { method: "PATCH", json: patch }),
  deleteChild: (id: number) => request<{ deleted: boolean }>(`/children/${id}`, { method: "DELETE" }),
  nextPassage: (childId: number, language?: ReadingLanguage) =>
    request<Passage>(`/passages/next?child_id=${childId}${language ? `&language=${language}` : ""}`),
  progress: (childId: number, language?: ReadingLanguage) =>
    request<Progress>(`/children/${childId}/progress${language ? `?language=${language}` : ""}`),
  getChild: (id: number) => request<Child>(`/children/${id}`),
  getPassage: (id: number) => request<Passage>(`/passages/${id}`),
  getAttempt: (id: number) => request<AttemptDetail>(`/attempts/${id}`),
  importAttempt: (body: AttemptImport) => request<AssessResult>("/attempts/import", { method: "POST", json: body }),
  practiceWords: (childId: number, language?: ReadingLanguage) =>
    request<PracticeList>(`/children/${childId}/practice${langQ(language)}`),
  practice: (audio: Blob, childId: number, word: string, language?: ReadingLanguage) => {
    const form = new FormData();
    form.append("audio", audio, `word.${extFor(audio.type)}`);
    form.append("child_id", String(childId));
    form.append("word", word);
    if (language) form.append("language", language);
    return request<PracticeResult>("/practice", { method: "POST", body: form, timeoutMs: 60000 });
  },
  level: (childId: number, language?: ReadingLanguage) => request<LevelInfo>(`/children/${childId}/level${langQ(language)}`),
  dashboard: (childId: number, language?: ReadingLanguage) =>
    request<DashboardData>(`/children/${childId}/dashboard${langQ(language)}`),
  overview: () => request<Overview>("/dashboard/overview"),
  assess: (
    audio: Blob,
    childId: number,
    passageId: number,
    opts: { clientAttemptId?: string; liveSessionId?: string } = {},
  ) => {
    const form = new FormData();
    form.append("audio", audio, `reading.${extFor(audio.type)}`);
    form.append("child_id", String(childId));
    form.append("passage_id", String(passageId));
    if (opts.clientAttemptId) form.append("client_attempt_id", opts.clientAttemptId);
    if (opts.liveSessionId) form.append("live_session_id", opts.liveSessionId);
    // Transcription on CPU can take a while.
    return request<AssessResult>("/assess", { method: "POST", body: form, timeoutMs: 120000 });
  },
};

export type HealthState = { kind: "unknown" } | { kind: "ok"; health: Health } | { kind: "unreachable" };

/**
 * Polls /health; calls `onChange` after every check. v3: every 15 s when the server is ready
 * or unreachable, faster (5 s) while Whisper is loading so the app switches back quickly.
 * Also checks immediately when the browser comes back online or the tab becomes visible.
 * Returns a stop function.
 */
export function pollHealth(
  onChange: (s: HealthState) => void,
  opts: { fastMs?: number; slowMs?: number; offlineMs?: number; check?: () => Promise<Health> } = {},
): () => void {
  const fastMs = opts.fastMs ?? 5000;
  const slowMs = opts.slowMs ?? 15000;
  const offlineMs = opts.offlineMs ?? (opts.fastMs !== undefined ? opts.fastMs : 15000);
  // No backend configured (static / Vercel build): report "unreachable" once → Browser mode.
  if (!HAS_BACKEND && !opts.check) {
    const t = setTimeout(() => onChange({ kind: "unreachable" }), 0);
    return () => clearTimeout(t);
  }
  const check = opts.check ?? (() => api.health());
  let stopped = false;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const tick = async () => {
    if (stopped || running) return;
    running = true;
    clearTimeout(timer);
    let state: HealthState;
    try {
      state = { kind: "ok", health: await check() };
    } catch {
      state = { kind: "unreachable" };
    }
    running = false;
    if (stopped) return;
    onChange(state);
    const next = state.kind === "unreachable" ? offlineMs : state.health.whisper === "loading" ? fastMs : slowMs;
    timer = setTimeout(tick, next);
  };
  const now = () => void tick();
  const onVisible = () => {
    if (typeof document !== "undefined" && document.visibilityState === "visible") now();
  };
  if (typeof window !== "undefined") window.addEventListener("online", now);
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
  void tick();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (typeof window !== "undefined") window.removeEventListener("online", now);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
  };
}
