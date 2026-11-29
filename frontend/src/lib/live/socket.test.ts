import { LiveSocket, LiveSocketError, readUrl, type WsCtor } from "./socket";
import { FakeWebSocket, fakeResult } from "./fakes.test-utils";

const Impl = FakeWebSocket as unknown as WsCtor;

function make() {
  return new LiveSocket({ childId: 7, passageId: 4, sessionId: "s-1", clientAttemptId: "c-1", WebSocketImpl: Impl, url: "ws://x/api/ws/read" });
}

beforeEach(() => FakeWebSocket.reset());

describe("LiveSocket", () => {
  it("builds the ws URL from the API base", () => {
    expect(readUrl(7, 4, "/api", { protocol: "https:", host: "app.example" })).toBe("wss://app.example/api/ws/read?child_id=7&passage_id=4");
    expect(readUrl(7, 4, "/api", { protocol: "http:", host: "localhost:5102" })).toBe("ws://localhost:5102/api/ws/read?child_id=7&passage_id=4");
    expect(readUrl(1, 2, "http://h:8000/api")).toBe("ws://h:8000/api/ws/read?child_id=1&passage_id=2");
  });

  it("sends start on open, resolves on ready, streams, stops and resolves final", async () => {
    const s = make();
    const ready = s.connect();
    await Promise.resolve();
    const ws = FakeWebSocket.last();
    expect(ws.binaryType).toBe("arraybuffer");
    expect(ws.json[0]).toEqual({ type: "start", child_id: 7, passage_id: 4, sample_rate: 16000, session_id: "s-1", client_attempt_id: "c-1" });
    ws.serverSend({ type: "ready", session_id: "s-1", max_audio_sec: 90, live: true });
    await ready;
    expect(s.live).toBe(true);
    const partial = vi.fn();
    s.on.partial = partial;
    expect(s.sendFrame(new ArrayBuffer(8000))).toBe(true);
    ws.serverSend({ type: "partial", words: [{ index: 0, status: "correct" }], current_index: 1, elapsed_sec: 1.5 });
    expect(partial).toHaveBeenCalledWith(expect.objectContaining({ current_index: 1 }));
    const final = s.stop();
    expect(ws.json.at(-1)).toEqual({ type: "stop" });
    expect(s.sendFrame(new ArrayBuffer(2))).toBe(false); // nothing after stop
    ws.serverSend({ type: "final", result: fakeResult({ source: "live" }) });
    await expect(final).resolves.toMatchObject({ attempt_id: 42, source: "live" });
    ws.serverClose(1000);
    expect(ws.binary).toHaveLength(1);
  });

  it("BUSY before ready: rejects without fallback (try later)", async () => {
    const s = make();
    const ready = s.connect();
    await Promise.resolve();
    FakeWebSocket.last().serverSend({ type: "error", code: "BUSY", message_hi: "अभी बहुत बच्चे पढ़ रहे हैं।", message_en: "busy" });
    const e = await ready.catch((x: LiveSocketError) => x);
    expect(e).toBeInstanceOf(LiveSocketError);
    expect(e).toMatchObject({ code: "BUSY", fallback: false, message_hi: "अभी बहुत बच्चे पढ़ रहे हैं।" });
  });

  it("other errors / connection failures before ready → fallback", async () => {
    FakeWebSocket.script = (ws) => ws.fail();
    const e = await make().connect().catch((x: LiveSocketError) => x);
    expect(e).toMatchObject({ code: "connect_failed", fallback: true });

    FakeWebSocket.script = (ws) => {
      ws.open();
      ws.serverSend({ type: "error", code: "internal_error", message_hi: "x", message_en: "y" });
    };
    expect(await make().connect().catch((x: LiveSocketError) => x)).toMatchObject({ code: "internal_error", fallback: true });
  });

  it("times out waiting for ready", async () => {
    FakeWebSocket.script = () => {}; // never opens
    const s = new LiveSocket({ childId: 1, passageId: 1, sessionId: "s", clientAttemptId: "c", WebSocketImpl: Impl, url: "ws://x", readyTimeoutMs: 20 });
    expect(await s.connect().catch((x: LiveSocketError) => x)).toMatchObject({ code: "timeout", fallback: true });
  });

  it("a drop mid-reading reports `lost` and rejects final", async () => {
    const s = make();
    const ready = s.connect();
    await Promise.resolve();
    const ws = FakeWebSocket.last();
    ws.serverSend({ type: "ready", session_id: "s-1", max_audio_sec: 90, live: false });
    await ready;
    const lost = vi.fn();
    s.on.lost = lost;
    ws.serverClose(1006);
    expect(lost).toHaveBeenCalledTimes(1);
    await expect(s.final).rejects.toMatchObject({ code: "closed", fallback: true });
  });

  it("server-initiated stopping", async () => {
    const s = make();
    const ready = s.connect();
    await Promise.resolve();
    const ws = FakeWebSocket.last();
    ws.serverSend({ type: "ready", session_id: "s-1", max_audio_sec: 90, live: true });
    await ready;
    const stopping = vi.fn();
    s.on.stopping = stopping;
    ws.serverSend({ type: "stopping", reason: "silence" });
    expect(stopping).toHaveBeenCalledWith("silence");
    expect(s.sendFrame(new ArrayBuffer(2))).toBe(false);
  });

  it("cancel sends cancel and closes", async () => {
    const s = make();
    const ready = s.connect();
    await Promise.resolve();
    const ws = FakeWebSocket.last();
    ws.serverSend({ type: "ready", session_id: "s-1", max_audio_sec: 90, live: true });
    await ready;
    s.cancel();
    expect(ws.json.at(-1)).toEqual({ type: "cancel" });
    expect(ws.closedWith).toBe(1000);
    await expect(s.final).rejects.toMatchObject({ fallback: false });
  });

  it("ignores malformed server frames", async () => {
    const s = make();
    const ready = s.connect();
    await Promise.resolve();
    const ws = FakeWebSocket.last();
    ws.onmessage?.({ data: "not json" });
    ws.onmessage?.({ data: new ArrayBuffer(2) });
    ws.serverSend({ type: "ready", session_id: "s-1", max_audio_sec: 90, live: true });
    await expect(ready).resolves.toBeUndefined();
  });
});
