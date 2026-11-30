import { pickIndianVoice, pickVoice, Speaker, splitForSpeech } from "./tts";

class FakeUtterance {
  text: string;
  lang = "";
  rate = 1;
  voice: unknown = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

const voice = (name: string, lang: string) => ({ name, lang }) as SpeechSynthesisVoice;
const VOICES = [voice("English US", "en-US"), voice("Lekha", "hi-IN"), voice("Google हिन्दी", "hi-IN"), voice("Rishi", "en-IN"), voice("Veena", "en-IN")];

function installSynth() {
  const spoken: FakeUtterance[] = [];
  const synth = {
    getVoices: () => VOICES,
    speak: vi.fn((u: FakeUtterance) => spoken.push(u)),
    cancel: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  return { synth, spoken };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("pickVoice", () => {
  it("always a female voice: Google हिन्दी for Hindi, a female en-IN voice for English — never Rishi", () => {
    expect(pickVoice(VOICES, "hi")?.name).toBe("Google हिन्दी");
    expect(pickVoice(VOICES, "en")?.name).toBe("Veena");
    expect(pickVoice([voice("Rishi", "en-IN"), voice("Google UK English Male", "en-GB"), voice("Google UK English Female", "en-GB")], "en")?.name).toBe(
      "Google UK English Female",
    );
    expect(pickVoice([voice("Rishi", "en-IN"), voice("Samantha", "en-US")], "en")?.name).toBe("Samantha");
    expect(pickVoice([voice("Madhur", "hi-IN"), voice("Lekha", "hi-IN")], "hi")?.name).toBe("Lekha");
    expect(pickVoice([voice("English US", "en-US")], "hi")).toBeNull();
  });
});

describe("Speaker queue", () => {
  let env: ReturnType<typeof installSynth>;
  beforeEach(() => {
    env = installSynth();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete (window as { speechSynthesis?: unknown }).speechSynthesis;
  });

  it("enqueue plays utterances in order and resolves each when spoken", async () => {
    const s = new Speaker();
    s.rate = 0.8;
    const done: string[] = [];
    const a = s.enqueue("पहला").then(() => done.push("a"));
    const b = s.enqueue("दूसरा").then(() => done.push("b"));
    await flush();
    expect(env.spoken.map((u) => u.text)).toEqual(["पहला"]);
    expect(env.spoken[0].lang).toBe("hi-IN");
    expect(env.spoken[0].rate).toBe(0.8);
    expect((env.spoken[0].voice as SpeechSynthesisVoice).name).toBe("Google हिन्दी");
    env.spoken[0].onend?.();
    await a;
    await flush();
    expect(env.spoken.map((u) => u.text)).toEqual(["पहला", "दूसरा"]);
    env.spoken[1].onend?.();
    await b;
    expect(done).toEqual(["a", "b"]);
    expect(s.speaking).toBe(false);
  });

  it("speak() cancels what is playing and queued, resolving their promises", async () => {
    const s = new Speaker();
    const first = s.enqueue("one", "en");
    const second = s.enqueue("two", "en");
    await flush();
    const third = s.speak("three", "en");
    await expect(first).resolves.toBeUndefined();
    await expect(second).resolves.toBeUndefined();
    expect(env.synth.cancel).toHaveBeenCalled();
    await flush();
    expect(env.spoken.map((u) => u.text)).toEqual(["one", "three"]);
    expect(env.spoken[1].lang).toBe("en-IN");
    env.spoken[1].onend?.();
    await expect(third).resolves.toBeUndefined();
  });

  it("hasHindiVoice reflects installed voices", async () => {
    expect(await new Speaker().hasHindiVoice()).toBe(true);
  });

  it("resolves immediately when speech synthesis is unavailable", async () => {
    delete (window as { speechSynthesis?: unknown }).speechSynthesis;
    await expect(new Speaker().speak("नमस्ते")).resolves.toBeUndefined();
  });

  it("uses the TTS service for both Hindi and English, even when the device has Indian voices", async () => {
    const playedUrls: string[] = [];
    class FakeAudio {
      src: string;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(src: string) {
        this.src = src;
        playedUrls.push(src);
      }
      play() {
        queueMicrotask(() => this.onended?.());
        return Promise.resolve();
      }
      pause() {}
    }
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 })));
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn((b: Blob) => `blob:${b.size}:${playedUrls.length}`),
      revokeObjectURL: vi.fn(),
    });

    const s = new Speaker();
    const serverUrls: string[] = [];
    s.server = {
      url: (text, lang, speed) => {
        const u = `/api/tts?lang=${lang}&speed=${speed.toFixed(2)}&text=${text}`;
        serverUrls.push(u);
        return u;
      },
    };
    await s.speak("नमस्ते", "hi");
    await s.speak("Hello", "en");
    expect(serverUrls.length).toBe(2);
    expect(serverUrls[0]).toContain("lang=hi");
    expect(serverUrls[1]).toContain("lang=en");
    expect(env.spoken.length).toBe(0);
  });
});

describe("splitForSpeech", () => {
  it("splits a story into sentence-sized pieces, joining very short sentences", () => {
    expect(splitForSpeech("आज बारिश हुई। राजू ने कागज़ की नाव बनाई। नाव पानी में चली। राजू ताली बजाने लगा।")).toEqual([
      "आज बारिश हुई। राजू ने कागज़ की नाव बनाई।",
      "नाव पानी में चली। राजू ताली बजाने लगा।",
    ]);
    expect(splitForSpeech("Hello! I'm Ollie the Owl.")).toEqual(["Hello! I'm Ollie the Owl."]);
    expect(splitForSpeech("आज बारिश हुई। राजू ने कागज़ की नाव बनाई।", 160, 60)).toEqual([
      "आज बारिश हुई।",
      "राजू ने कागज़ की नाव बनाई।",
    ]);
    const long = "word ".repeat(80).trim() + ".";
    expect(splitForSpeech(long).every((p) => p.length <= 160)).toBe(true);
    expect(splitForSpeech(long).join(" ")).toBe(long);
  });
});

describe("pickIndianVoice", () => {
  it("one Indian female voice: Google हिन्दी for Hindi, and for English too unless there is a female en-IN voice", () => {
    const google = voice("Google हिन्दी", "hi-IN");
    expect(pickIndianVoice([voice("Google US English", "en-US"), google], "hi")).toBe(google);
    expect(pickIndianVoice([voice("Google US English", "en-US"), voice("Rishi", "en-IN"), google], "en")).toBe(google);
    expect(pickIndianVoice([google, voice("Veena", "en-IN")], "en")?.name).toBe("Veena");
    expect(pickIndianVoice([voice("Madhur", "hi-IN"), voice("Samantha", "en-US")], "hi")).toBeNull();
  });
});
