// Typed client for the Padho Bolo backend (contracts/api.md).
import type {
  ApiError,
  AssessResult,
  Child,
  ChildCreate,
  ChildUpdate,
  Health,
  Passage,
  Progress,
  ReadingLanguage,
} from "@contracts/types";

export const API_BASE: string = (import.meta.env.VITE_API_URL as string | undefined) || "/api";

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

export const api = {
  health: (signal?: AbortSignal) => request<Health>("/health", { timeoutMs: 4000, signal }),
  listChildren: () => request<Child[]>("/children"),
  createChild: (c: ChildCreate) => request<Child>("/children", { method: "POST", json: c }),
  updateChild: (id: number, patch: ChildUpdate) => request<Child>(`/children/${id}`, { method: "PATCH", json: patch }),
  deleteChild: (id: number) => request<{ deleted: boolean }>(`/children/${id}`, { method: "DELETE" }),
  nextPassage: (childId: number, language?: ReadingLanguage) =>
    request<Passage>(`/passages/next?child_id=${childId}${language ? `&language=${language}` : ""}`),
  progress: (childId: number, language?: ReadingLanguage) =>
    request<Progress>(`/children/${childId}/progress${language ? `?language=${language}` : ""}`),
  assess: (audio: Blob, childId: number, passageId: number) => {
    const form = new FormData();
    form.append("audio", audio, `reading.${extFor(audio.type)}`);
    form.append("child_id", String(childId));
    form.append("passage_id", String(passageId));
    // Transcription on CPU can take a while.
    return request<AssessResult>("/assess", { method: "POST", body: form, timeoutMs: 120000 });
  },
};

export type HealthState = { kind: "unknown" } | { kind: "ok"; health: Health } | { kind: "unreachable" };

/**
 * Polls /health; calls `onChange` after every check. Polls quickly while the
 * backend is not ready, slowly once it is. Returns a stop function.
 */
export function pollHealth(
  onChange: (s: HealthState) => void,
  opts: { fastMs?: number; slowMs?: number; check?: () => Promise<Health> } = {},
): () => void {
  const fastMs = opts.fastMs ?? 5000;
  const slowMs = opts.slowMs ?? 30000;
  const check = opts.check ?? (() => api.health());
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const tick = async () => {
    let state: HealthState;
    try {
      state = { kind: "ok", health: await check() };
    } catch {
      state = { kind: "unreachable" };
    }
    if (stopped) return;
    onChange(state);
    const ready = state.kind === "ok" && state.health.whisper === "ready";
    timer = setTimeout(tick, ready ? slowMs : fastMs);
  };
  void tick();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
