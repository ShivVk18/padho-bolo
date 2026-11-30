// Ported validators (from the old backend) + the Next.js AI route handlers with a mocked Gemini.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanStory, containsNumber, isValidHindi, storyTargets, validateStory, wordRange } from "./rules";
import { resetLlmPause } from "./llm.server";
import { POST as feedbackPOST } from "@/app/api/ai/feedback/route";
import { POST as storyPOST } from "@/app/api/ai/story/route";
import { GET as statusGET } from "@/app/api/ai/status/route";

describe("rules", () => {
  it("checks numbers in Latin or Devanagari digits, whole numbers only", () => {
    expect(containsNumber("आज 42 शब्द", 42)).toBe(true);
    expect(containsNumber("आज ४२ शब्द", 42)).toBe(true);
    expect(containsNumber("आज 142 शब्द", 42)).toBe(false);
  });
  it("accepts warm Hindi with the exact score, rejects English or a wrong number", () => {
    expect(isValidHindi("शाबाश! आज रिया ने 42 शब्द प्रति मिनट सही पढ़े।", 42)).toBe(true);
    expect(isValidHindi("Great job, Riya read 42 words per minute today.", 42)).toBe(false);
    expect(isValidHindi("आज रिया ने 40 शब्द प्रति मिनट पढ़े।", 42)).toBe(false);
  });
  it("validates stories: script, length for grade/level, target words, blocklist", () => {
    const [lo] = wordRange(1, 1);
    const ok = cleanStory(("गाय खेत में घास खाती है. " as string).repeat(3), "hi");
    expect(ok.endsWith("।")).toBe(true);
    expect(validateStory(ok, 1, ["गाय"], "hi", 1)).toBe(ok.split(" ").length >= lo);
    expect(validateStory(ok, 1, ["बिल्ली"], "hi", 1)).toBe(false);
    expect(validateStory("चोर " + ok, 1, ["गाय"], "hi", 1)).toBe(false);
    expect(storyTargets(["गाय", "cow", "खेत", "घास", "दूध"], "hi")).toEqual(["गाय", "खेत", "घास"]);
  });
});

// A Gemini generateContent response (what @google/genai receives over HTTP).
function chat(text: string) {
  return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
const json = (body: unknown) => new Request("http://x/api", { method: "POST", body: JSON.stringify(body) });

describe("AI routes", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    resetLlmPause();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("LLM_API_KEY", "test-key");
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("status reports whether a key is configured, never the key", async () => {
    const on = await (await statusGET()).json();
    expect(on).toEqual({ llm: true, model: "gemini-3.8-flash" });
    vi.stubEnv("LLM_API_KEY", "");
    expect((await (await statusGET()).json()).llm).toBe(false);
  });

  it("feedback: Gemini text that passes validation; key sent as a bearer token", async () => {
    fetchMock.mockResolvedValue(chat("शाबाश! आज अनु ने 35 शब्द प्रति मिनट सही पढ़े। 'खेत' कल फिर पढ़ेंगे।"));
    const r = await (await feedbackPOST(json({ name: "अनु", cwpm: 35, correct: 20, change_vs_last: null, difficult_words: ["खेत"], band: "yellow", language: "hi" }))).json();
    expect(r.text).toContain("35");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("generativelanguage.googleapis.com");
    expect(String(url)).toContain("models/gemini-3.8-flash:generateContent");
    const headers = new Headers(init.headers);
    expect(headers.get("x-goog-api-key")).toBe("test-key");
    const body = JSON.parse(init.body);
    expect(body.generationConfig.thinkingConfig.thinkingLevel).toBe("LOW");
    expect(body.systemInstruction.parts[0].text).toContain("Hindi");
  });

  it("feedback: invented numbers or a failing API → null (the app keeps its template)", async () => {
    fetchMock.mockResolvedValue(chat("आज अनु ने 99 शब्द प्रति मिनट पढ़े।"));
    expect((await (await feedbackPOST(json({ name: "अनु", cwpm: 35, correct: 20 }))).json()).text).toBeNull();
    resetLlmPause();
    fetchMock.mockResolvedValue(new Response("quota", { status: 429 }));
    expect((await (await feedbackPOST(json({ name: "अनु", cwpm: 35, correct: 20 }))).json()).text).toBeNull();
  });

  it("feedback: no key → no network call", async () => {
    vi.stubEnv("LLM_API_KEY", "");
    expect((await (await feedbackPOST(json({ name: "अनु", cwpm: 35, correct: 20 }))).json()).text).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("story: returns only a validated story that uses the practice words", async () => {
    const story = "गाय खेत में घास खाती है। गाय दूध देती है। सब खुश हैं।";
    fetchMock.mockResolvedValue(chat(story));
    const r = await (await storyPOST(json({ grade: 1, level: 1, language: "hi", targets: ["गाय"] }))).json();
    expect(r.text).toBe(story);
    fetchMock.mockResolvedValue(chat("A story in English."));
    resetLlmPause();
    expect((await (await storyPOST(json({ grade: 1, level: 1, language: "hi", targets: ["गाय"] }))).json()).text).toBeNull();
  });
});
