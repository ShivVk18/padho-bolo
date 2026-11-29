import { chooseStrategy } from "@/lib/live/reading";
import { mergeWords } from "./index";
import { toDevanagari } from "./translit";
import { phoneticKey } from "@/lib/scoring";

test("Urdu-script Whisper output becomes Devanagari that matches by sound", () => {
  expect(toDevanagari("گھر")).toBe("गर");
  expect(phoneticKey(toDevanagari("گھر"))).toBe(phoneticKey("घर"));
  expect(phoneticKey(toDevanagari("پانی"))).toBe(phoneticKey("पानी"));
  expect(toDevanagari("नमस्ते")).toBe("नमस्ते");
});

test("sliding windows merge into one transcript without repeats", () => {
  expect(mergeWords(["a", "b", "c"], ["b", "c", "d", "e"])).toEqual(["a", "b", "c", "d", "e"]);
  expect(mergeWords([], ["a", "b"])).toEqual(["a", "b"]);
  expect(mergeWords(["a", "b"], ["c"])).toEqual(["a", "b", "c"]);
});

test("offline: the in-browser model is preferred over Web Speech (private)", () => {
  const env = { demo: false, mode: "browser" as const, connection: "offline" as const, wsSupported: true, pcmSupported: true, recorderSupported: true, webSpeechSupported: true };
  expect(chooseStrategy({ ...env, browserAsr: true })).toBe("browser");
  expect(chooseStrategy({ ...env, browserAsr: false })).toBe("webspeech");
  expect(chooseStrategy({ ...env, connection: "online", mode: "server" as const, browserAsr: true })).toBe("ws");
});
