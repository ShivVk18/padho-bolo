import type { AssessResult } from "@contracts/types";
import type { AssessInput, Backend } from "@/lib/service";
import { chooseStrategy, LiveReading, type AssessExtras, type ReadingOptions, type StrategyEnv } from "./reading";
import type { WsCtor } from "./socket";
import { child, FakeCapture, FakeListener, FakeWebSocket, fakeResult, passage } from "./fakes.test-utils";

const env: StrategyEnv = { demo: false, mode: "server", connection: "online", wsSupported: true, pcmSupported: true, recorderSupported: true, webSpeechSupported: true };

describe("chooseStrategy (contract fallback order)", () => {
  it("online + WS → live websocket", () => expect(chooseStrategy(env)).toBe("ws"));
  it("no WebSocket → upload", () => expect(chooseStrategy({ ...env, wsSupported: false })).toBe("upload"));
  it("no PCM capture but MediaRecorder → upload", () => expect(chooseStrategy({ ...env, pcmSupported: false })).toBe("upload"));
  it("offline / browser mode → Web Speech", () => {
    expect(chooseStrategy({ ...env, connection: "offline", mode: "browser" })).toBe("webspeech");
    expect(chooseStrategy({ ...env, mode: "browser", connection: "starting" })).toBe("webspeech");
  });
  it("offline without Web Speech → unsupported", () =>
    expect(chooseStrategy({ ...env, mode: "browser", webSpeechSupported: false })).toBe("unsupported"));
  it("demo wins over everything", () => {
    expect(chooseStrategy({ ...env, demo: true })).toBe("demo");
    expect(chooseStrategy({ ...env, mode: "demo", connection: "demo" })).toBe("demo");
  });
});

type Assess = (i: AssessInput & AssessExtras) => Promise<AssessResult>;

function setup(over: Partial<ReadingOptions> = {}, assess?: Assess) {
  const capture = new FakeCapture();
  const listener = new FakeListener();
  const assessFn = vi.fn<Assess>(assess ?? (async () => fakeResult({ attempt_id: 77 })));
  const backend = { kind: "server", assess: assessFn } as unknown as Backend;
  const r = new LiveReading({
    child,
    passage,
    strategy: "ws",
    backend,
    sessionId: "sess",
    clientAttemptId: "cid",
    WebSocketImpl: FakeWebSocket as unknown as WsCtor,
    wsUrl: "ws://test/api/ws/read",
    makeCapture: () => capture,
    makeListener: () => listener,
    ...over,
  });
  const highlight = vi.fn();
  const autoStop = vi.fn();
  const strategy = vi.fn();
  r.on = { highlight, autoStop, strategy };
  return { r, capture, listener, assessFn, highlight, autoStop, strategy };
}

const ready = (ws: FakeWebSocket, live = true) => ws.serverSend({ type: "ready", session_id: "sess", max_audio_sec: 90, live });

beforeEach(() => FakeWebSocket.reset());

describe("LiveReading — websocket path", () => {
  it("streams gated frames, forwards partials, final → server route id", async () => {
    FakeWebSocket.script = (ws) => {
      ws.open();
      ready(ws);
    };
    const { r, capture, highlight, assessFn } = setup();
    await r.prepare();
    const ws = FakeWebSocket.last();
    capture.emit(2); // countdown: gate is off → nothing sent
    expect(ws.binary).toHaveLength(0);
    await r.begin();
    capture.emit(3);
    expect(ws.binary).toHaveLength(3);
    expect(ws.binary[0].byteLength).toBe(8000);
    ws.serverSend({ type: "partial", words: [{ index: 0, status: "correct" }], current_index: 1, elapsed_sec: 0.75 });
    expect(highlight).toHaveBeenCalledWith({ type: "partial", words: [{ index: 0, status: "correct" }], current_index: 1 });
    const { promise } = r.stop();
    expect(ws.binary).toHaveLength(4); // last partial frame flushed before stop
    expect(ws.json.at(-1)).toEqual({ type: "stop" });
    ws.serverSend({ type: "final", result: fakeResult({ attempt_id: 9, source: "live" }) });
    await expect(promise).resolves.toMatchObject({ routeId: "9", result: { source: "live" } });
    expect(assessFn).not.toHaveBeenCalled();
    expect(r.bufferedFrames).toBe(0); // local copy dropped
  });

  it("server-initiated stopping triggers autoStop", async () => {
    FakeWebSocket.script = (ws) => {
      ws.open();
      ready(ws);
    };
    const { r, autoStop } = setup();
    await r.prepare();
    await r.begin();
    FakeWebSocket.last().serverSend({ type: "stopping", reason: "silence" });
    expect(autoStop).toHaveBeenCalledTimes(1);
  });

  it("WS cannot connect → upload fallback with the same client_attempt_id", async () => {
    FakeWebSocket.script = (ws) => ws.fail();
    const { r, capture, assessFn, strategy } = setup();
    await r.prepare();
    expect(r.strategy).toBe("upload");
    expect(strategy).toHaveBeenCalledWith("upload");
    await r.begin();
    capture.emit(4);
    const { promise } = r.stop();
    await expect(promise).resolves.toEqual({ routeId: "77", result: expect.objectContaining({ attempt_id: 77 }) });
    const input = assessFn.mock.calls[0][0];
    expect(input.clientAttemptId).toBe("cid");
    expect(input.liveSessionId).toBe("sess");
    expect(input.audio?.type).toBe("audio/wav");
    expect(input.audio?.size).toBe(44 + 4 * 8000 + 100);
  });

  it("socket drops mid-reading → keeps recording, uploads everything", async () => {
    FakeWebSocket.script = (ws) => {
      ws.open();
      ready(ws);
    };
    const { r, capture, assessFn, strategy } = setup();
    await r.prepare();
    await r.begin();
    capture.emit(2);
    FakeWebSocket.last().serverClose(1006);
    expect(strategy).toHaveBeenCalledWith("upload");
    capture.emit(2);
    await r.stop().promise;
    expect(assessFn.mock.calls[0][0].audio?.size).toBe(44 + 4 * 8000 + 100);
  });

  it("socket drops during the final pass → upload (idempotent retry)", async () => {
    FakeWebSocket.script = (ws) => {
      ws.open();
      ready(ws);
    };
    const { r, capture, assessFn } = setup();
    await r.prepare();
    await r.begin();
    capture.emit(2);
    const { promise } = r.stop();
    FakeWebSocket.last().serverClose(1006);
    await expect(promise).resolves.toMatchObject({ routeId: "77" });
    expect(assessFn.mock.calls[0][0].clientAttemptId).toBe("cid");
  });

  it("BUSY → no fallback, the mic is released", async () => {
    FakeWebSocket.script = (ws) => {
      ws.open();
      ws.serverSend({ type: "error", code: "BUSY", message_hi: "अभी बहुत बच्चे पढ़ रहे हैं।", message_en: "busy" });
    };
    const { r, capture } = setup();
    await expect(r.prepare()).rejects.toMatchObject({ kind: "server", code: "BUSY", message_hi: "अभी बहुत बच्चे पढ़ रहे हैं।" });
    expect(capture.stopped).toBe(true);
  });

  it("mic denied → mic error, socket cancelled", async () => {
    FakeWebSocket.script = (ws) => {
      ws.open();
      ready(ws);
    };
    const { r, capture } = setup();
    capture.error = Object.assign(new Error("no"), { name: "NotAllowedError" });
    await expect(r.prepare()).rejects.toEqual({ kind: "mic", reason: "denied" });
  });

  it("cancel discards: sends cancel, no assess", async () => {
    FakeWebSocket.script = (ws) => {
      ws.open();
      ready(ws);
    };
    const { r, capture, assessFn } = setup();
    await r.prepare();
    await r.begin();
    capture.emit(3);
    r.cancel();
    expect(FakeWebSocket.last().json.at(-1)).toEqual({ type: "cancel" });
    expect(r.bufferedFrames).toBe(0);
    expect(capture.stopped).toBe(true);
    expect(assessFn).not.toHaveBeenCalled();
  });

  it("upload path auto-stops on local silence after speech", async () => {
    let t = 0;
    const { r, capture, autoStop } = setup({ strategy: "upload", now: () => t });
    await r.prepare();
    await r.begin();
    capture.emit(1, 0.2);
    for (let i = 0; i < 20; i++) {
      t += 250;
      capture.emit(1, 0);
    }
    expect(autoStop).toHaveBeenCalled();
  });
});

describe("LiveReading — offline (Web Speech) and demo", () => {
  it("interim text drives the same highlight reducer; stop → local route id", async () => {
    const { r, listener, highlight, assessFn } = setup({ strategy: "webspeech" }, async () => fakeResult({ attempt_id: 5 }));
    await r.prepare();
    await r.begin();
    expect(listener.lang).toBe("hi-IN");
    listener.onInterim?.("राम बाजार");
    expect(highlight).toHaveBeenCalledWith(expect.objectContaining({ type: "heard", heard: ["राम", "बाजार"] }));
    await expect(r.stop().promise).resolves.toMatchObject({ routeId: "local-5" });
    expect(assessFn.mock.calls[0][0].listen?.words[0].word).toBe("राम");
    expect(assessFn.mock.calls[0][0].clientAttemptId).toBe("cid");
  });

  it("demo: scripted marks, auto stop, demo-1", async () => {
    vi.useFakeTimers();
    try {
      const { r, highlight, autoStop } = setup(
        { strategy: "demo", demoDurationMs: 1000, demoScript: [{ atMs: 100, index: 0, status: "correct" }, { atMs: 200, index: 1, status: "wrong" }] },
        async () => fakeResult({ attempt_id: 999 }),
      );
      await r.prepare();
      await r.begin();
      vi.advanceTimersByTime(250);
      expect(highlight).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(800);
      expect(autoStop).toHaveBeenCalledTimes(1);
      await expect(r.stop().promise).resolves.toMatchObject({ routeId: "demo-1" });
    } finally {
      vi.useRealTimers();
    }
  });
});
