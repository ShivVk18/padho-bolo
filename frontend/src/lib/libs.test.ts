import { testHealth } from "@/test/fixtures";
import type { AttemptSummary } from "@contracts/types";
import { ApiClientError, pollHealth, request } from "./api";
import { feedbackEn, feedbackHi, weeklySummary } from "./feedback";
import { SilenceDetector } from "./recorder";
import { BrowserListener, buildResult, classifyError, type SpeechRecognitionLike } from "./webspeech";
import { localBackend, streakDays } from "./service";
import { LOCAL_PASSAGES, pickLocalPassage } from "@/data/passages";

describe("feedback templates", () => {
  const result = { cwpm: 42, correct: 30, difficult_words: ["बाज़ार", "खिड़की", "आम"] };
  it("matches the Hindi template style", () => {
    expect(feedbackHi({ name: "रिया", result, changeVsLast: 5 })).toBe(
      "आज रिया ने 42 शब्द प्रति मिनट सही पढ़े। कल से 5 ज़्यादा। 'बाज़ार' और 'खिड़की' में दिक्कत हुई। कल इन्हें फिर पढ़ेंगे।",
    );
  });
  it("is gentle for an empty read and never says fail", () => {
    const s = feedbackHi({ name: "रिया", result: { cwpm: 0, correct: 0, difficult_words: [] }, changeVsLast: null });
    expect(s).toContain("फिर से कोशिश");
    expect(feedbackEn({ name: "Riya", result: { ...result, difficult_words: [] }, changeVsLast: -3 })).not.toMatch(/fail/i);
  });
  it("summarises the week", () => {
    const now = new Date("2026-11-28T12:00:00Z");
    const a = (d: string, cwpm: number): AttemptSummary => ({ attempt_id: 1, started_at: d, language: "hi", cwpm, accuracy: 1, band: "green" });
    const s = weeklySummary("hi", "रिया", [a("2026-11-25T10:00:00Z", 30), a("2026-11-27T10:00:00Z", 40)], now);
    expect(s).toContain("2 कहानियाँ पढ़ीं");
    expect(s).toContain("10 शब्द ज़्यादा");
    expect(weeklySummary("en", "Riya", [], now)).toContain("hasn't read");
  });
});

describe("SilenceDetector", () => {
  it("stops after 4 s of silence only once speech started", () => {
    const d = new SilenceDetector(4000, 90000, 0.03);
    expect(d.push(0.001, 0)).toBeNull();
    expect(d.push(0.001, 6000)).toBeNull(); // silence before speech is fine
    expect(d.push(0.2, 7000)).toBeNull();
    expect(d.push(0.01, 10000)).toBeNull();
    expect(d.push(0.01, 11000)).toBe("silence");
  });
  it("stops at the max length", () => {
    const d = new SilenceDetector(4000, 90000);
    d.push(0.5, 0);
    expect(d.push(0.5, 90000)).toBe("max");
  });
});

describe("web speech fallback", () => {
  it("classifies errors", () => {
    expect(classifyError("no-speech")).toBe("no-speech");
    expect(classifyError("not-allowed")).toBe("not-allowed");
    expect(classifyError("network")).toBe("network");
    expect(classifyError("aborted")).toBe("other");
  });

  it("builds words with prob null and the duration override", () => {
    const r = buildResult(
      [
        { text: "सोनू अपनी", at: 3000 },
        { text: "दादी", at: 4500 },
      ],
      1000,
      4500,
    );
    expect(r.words.map((w) => w.word)).toEqual(["सोनू", "अपनी", "दादी"]);
    expect(r.words.every((w) => w.prob === null)).toBe(true);
    expect(r.durationSec).toBe(3.5);
    expect(r.words[2].start).toBe(r.words[1].end);
  });

  it("accumulates finals across auto-restarts", async () => {
    let now = 0;
    const instances: FakeRec[] = [];
    class FakeRec implements SpeechRecognitionLike {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: SpeechRecognitionLike["onresult"] = null;
      onerror: SpeechRecognitionLike["onerror"] = null;
      onend: SpeechRecognitionLike["onend"] = null;
      starts = 0;
      constructor() {
        instances.push(this);
      }
      start() {
        this.starts++;
      }
      stop() {
        this.onend?.();
      }
      abort() {}
      emit(text: string, isFinal: boolean) {
        const res = Object.assign([{ transcript: text, confidence: 0.9 }], { isFinal });
        this.onresult?.({ resultIndex: 0, results: Object.assign([res], { length: 1 }) });
      }
    }
    const l = new BrowserListener(FakeRec, () => now);
    l.start();
    const rec = instances[0];
    expect(rec.lang).toBe("hi-IN");
    expect(rec.continuous && rec.interimResults).toBe(true);
    now = 1000;
    rec.emit("सोनू", false);
    now = 2000;
    rec.emit("सोनू अपनी", true);
    rec.onend?.(); // browser ended the session — should restart
    expect(rec.starts).toBe(2);
    now = 5000;
    rec.emit("दादी", true);
    const r = await l.stop();
    expect(r.transcript).toBe("सोनू अपनी दादी");
    expect(r.durationSec).toBe(4);
  });
});

describe("api client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("parses the contract error format", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ error: { code: "child_not_found", message_hi: "बच्चा नहीं मिला", message_en: "Child not found" } }), {
          status: 404,
        }),
      ),
    );
    const err = await request("/children/9").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err).toMatchObject({ status: 404, code: "child_not_found", message_hi: "बच्चा नहीं मिला", message_en: "Child not found" });
  });

  it("maps network failures to status 0", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    const err = (await request("/health").catch((e: unknown) => e)) as ApiClientError;
    expect(err.isNetwork).toBe(true);
    expect(err.message_hi).toBeTruthy();
  });

  it("times out via AbortController", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_res, rej) => init.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")))),
      ),
    );
    const err = (await request("/health", { timeoutMs: 20 }).catch((e: unknown) => e)) as ApiClientError;
    expect(err.code).toBe("timeout");
  });

  it("pollHealth reports ok / unreachable", async () => {
    const seen: string[] = [];
    let n = 0;
    const stop = pollHealth((s) => seen.push(s.kind), {
      fastMs: 5,
      check: async () => {
        if (n++ === 0) throw new Error("down");
        return testHealth();
      },
    });
    await new Promise((r) => setTimeout(r, 40));
    stop();
    expect(seen.slice(0, 2)).toEqual(["unreachable", "ok"]);
  });
});

describe("local (browser fallback) backend", () => {
  it("creates a child, scores an attempt and reports progress", async () => {
    const child = await localBackend.createChild({ name: " मीना ", grade: 1, avatar: "cat" });
    expect(child.name).toBe("मीना");
    const passage = await localBackend.nextPassage(child);
    expect(passage.grade).toBe(1);
    const words = passage.text.replace(/[।,]/g, " ").split(/\s+/).filter(Boolean);
    const res = await localBackend.assess({
      child,
      passage,
      listen: {
        words: words.map((w) => ({ word: w, start: 0, end: 0, prob: null })),
        durationSec: 20,
        transcript: words.join(" "),
      },
    });
    expect(res.correct).toBe(res.total);
    expect(res.change_vs_last).toBeNull();
    expect(res.feedback_source).toBe("template");
    expect(res.feedback_text_hi).toContain("मीना");
    const p = await localBackend.progress(child);
    expect(p.attempts).toHaveLength(1);
    expect(p.best_cwpm).toBe(res.cwpm);
    expect(p.streak_days).toBe(1);
    const next = await localBackend.nextPassage(child);
    expect(next.id).not.toBe(passage.id);
    await localBackend.deleteChild(child.id);
    expect(await localBackend.listChildren()).toHaveLength(0);
  });

  it("streakDays counts consecutive days ending today or yesterday", () => {
    const today = new Date(2026, 10, 28, 12);
    const d = (day: number) => new Date(2026, 10, day, 9).toISOString();
    expect(streakDays([d(26), d(27), d(28)], today)).toBe(3);
    expect(streakDays([d(26), d(27)], today)).toBe(2);
    expect(streakDays([d(25)], today)).toBe(0);
  });

  it("bundles original passages for every grade", () => {
    for (const g of [1, 2, 3]) expect(LOCAL_PASSAGES.some((p) => p.grade === g)).toBe(true);
    expect(pickLocalPassage(2, 201, () => 0).id).not.toBe(201);
  });
});
