// WebSocket client for WS /api/ws/read (contracts/ws-protocol.md). No React; testable with a fake WebSocket.
import { authToken } from "@/lib/auth";
import type { AssessResult, WsClientMessage, WsErrorCode, WsServerMessage } from "@contracts/types";
import { wsUrl } from "@/lib/api";

export type WsCtor = new (url: string) => WebSocket;

/** Errors before `ready` that must NOT fall back to upload (the server said "try later"). */
export const NO_FALLBACK_CODES: ReadonlySet<string> = new Set<WsErrorCode>(["BUSY", "asr_loading"]);

export class LiveSocketError extends Error {
  readonly code: WsErrorCode | "connect_failed" | "closed" | "timeout";
  readonly message_hi: string;
  readonly message_en: string;
  /** true when the client should switch to the upload fallback */
  readonly fallback: boolean;

  constructor(code: LiveSocketError["code"], message_hi = "", message_en = "", fallback = !NO_FALLBACK_CODES.has(code)) {
    super(message_en || code);
    this.name = "LiveSocketError";
    this.code = code;
    this.message_hi = message_hi;
    this.message_en = message_en;
    this.fallback = fallback;
  }
}

export function readUrl(childId: number, passageId: number, base?: string, loc?: Pick<Location, "protocol" | "host">): string {
  const path = `/ws/read?child_id=${childId}&passage_id=${passageId}`;
  return base === undefined ? wsUrl(path) : wsUrl(path, base, loc ?? window.location);
}

export interface LiveSocketOptions {
  childId: number;
  passageId: number;
  sessionId: string;
  clientAttemptId: string;
  url?: string;
  WebSocketImpl?: WsCtor;
  /** max wait for "ready" */
  readyTimeoutMs?: number;
}

type Handlers = {
  partial?: (m: Extract<WsServerMessage, { type: "partial" }>) => void;
  stopping?: (reason: Extract<WsServerMessage, { type: "stopping" }>["reason"]) => void;
  /** the socket dropped / errored after ready and before final */
  lost?: (e: LiveSocketError) => void;
};

/**
 * Lifecycle: connect() → resolves on "ready" (rejects with LiveSocketError otherwise) →
 * sendFrame()* → stop() → `final` resolves with the AssessResult. cancel() discards everything.
 */
export class LiveSocket {
  private ws: WebSocket | null = null;
  private readonly opts: LiveSocketOptions;
  private state: "idle" | "connecting" | "ready" | "stopping" | "done" = "idle";
  private resolveFinal!: (r: AssessResult) => void;
  private rejectFinal!: (e: LiveSocketError) => void;
  readonly final: Promise<AssessResult>;
  live = false;
  maxAudioSec = 90;
  on: Handlers = {};

  constructor(opts: LiveSocketOptions) {
    this.opts = opts;
    this.final = new Promise<AssessResult>((res, rej) => {
      this.resolveFinal = res;
      this.rejectFinal = rej;
    });
    this.final.catch(() => {}); // handled by whoever awaits it
  }

  get isOpen(): boolean {
    return this.state === "ready";
  }

  get phase(): string {
    return this.state;
  }

  connect(): Promise<void> {
    const Impl = this.opts.WebSocketImpl ?? (typeof WebSocket !== "undefined" ? WebSocket : undefined);
    if (!Impl) return Promise.reject(new LiveSocketError("connect_failed"));
    this.state = "connecting";
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const fail = (e: LiveSocketError) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.state = "done";
        this.rejectFinal(e);
        try {
          this.ws?.close();
        } catch {
          /* ignore */
        }
        reject(e);
      };
      const timer = setTimeout(() => fail(new LiveSocketError("timeout")), this.opts.readyTimeoutMs ?? 6000);
      let ws: WebSocket;
      try {
        ws = new Impl(this.opts.url ?? readUrl(this.opts.childId, this.opts.passageId));
      } catch {
        fail(new LiveSocketError("connect_failed"));
        return;
      }
      ws.binaryType = "arraybuffer";
      this.ws = ws;
      ws.onopen = () => {
        const start: WsClientMessage = {
          type: "start",
          child_id: this.opts.childId,
          passage_id: this.opts.passageId,
          sample_rate: 16000,
          session_id: this.opts.sessionId,
          client_attempt_id: this.opts.clientAttemptId,
        };
        const token = authToken(); // v4: browsers can't set WS headers, so the token rides in `start`
        if (token) start.token = token;
        ws.send(JSON.stringify(start));
      };
      ws.onmessage = (ev: MessageEvent) => {
        if (typeof ev.data !== "string") return;
        let msg: WsServerMessage;
        try {
          msg = JSON.parse(ev.data) as WsServerMessage;
        } catch {
          return;
        }
        if (!settled) {
          if (msg.type === "ready") {
            settled = true;
            clearTimeout(timer);
            this.state = "ready";
            this.live = msg.live;
            this.maxAudioSec = msg.max_audio_sec;
            resolve();
          } else if (msg.type === "error") {
            fail(new LiveSocketError(msg.code, msg.message_hi, msg.message_en));
          }
          return;
        }
        this.handle(msg);
      };
      ws.onerror = () => {
        if (!settled) fail(new LiveSocketError("connect_failed"));
      };
      ws.onclose = () => {
        if (!settled) {
          fail(new LiveSocketError("connect_failed"));
          return;
        }
        if (this.state === "ready" || this.state === "stopping") {
          const e = new LiveSocketError("closed");
          const wasReading = this.state === "ready";
          this.state = "done";
          this.rejectFinal(e);
          if (wasReading) this.on.lost?.(e);
        }
      };
    });
  }

  private handle(msg: WsServerMessage) {
    switch (msg.type) {
      case "partial":
        if (this.state === "ready") this.on.partial?.(msg);
        break;
      case "stopping":
        if (this.state === "ready") {
          this.state = "stopping";
          this.on.stopping?.(msg.reason);
        }
        break;
      case "final":
        this.state = "done";
        this.resolveFinal(msg.result);
        break;
      case "error": {
        const e = new LiveSocketError(msg.code, msg.message_hi, msg.message_en, true);
        const wasReading = this.state === "ready";
        this.state = "done";
        this.rejectFinal(e);
        if (wasReading) this.on.lost?.(e);
        break;
      }
      default:
        break;
    }
  }

  sendFrame(frame: ArrayBuffer): boolean {
    if (this.state !== "ready" || !this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(frame);
    return true;
  }

  /** "रुकें": the server starts the final pass. Returns `final`. */
  stop(): Promise<AssessResult> {
    if (this.state === "ready" && this.ws) {
      this.state = "stopping";
      this.ws.send(JSON.stringify({ type: "stop" } satisfies WsClientMessage));
    }
    return this.final;
  }

  /** Parent confirmed leaving: the server discards everything. */
  cancel(): void {
    if (this.ws && (this.state === "ready" || this.state === "stopping")) {
      try {
        this.ws.send(JSON.stringify({ type: "cancel" } satisfies WsClientMessage));
      } catch {
        /* ignore */
      }
    }
    this.state = "done";
    this.rejectFinal(new LiveSocketError("closed", "", "cancelled", false));
    try {
      this.ws?.close(1000);
    } catch {
      /* ignore */
    }
  }
}
