import { describe, expect, it } from "vitest";
import { hindiNumber, hindiToChunks, hindiToIpa } from "./hindiG2P";

describe("Hindi → IPA for the Kokoro voice", () => {
  it("deletes the inherent schwa the way Hindi is spoken", () => {
    expect(hindiToIpa("कमल")).toBe("kəməl");
    expect(hindiToIpa("बचपन")).toBe("bəʧpən");
    expect(hindiToIpa("घर")).toBe("ɡʰəɾ");
    expect(hindiToIpa("शब्द")).toBe("ʃəbd");
    expect(hindiToIpa("मित्र")).toBe("mɪtɾə");
  });
  it("handles nukta, nasal marks and conjuncts", () => {
    expect(hindiToIpa("खिड़की")).toBe("kʰɪɽkiː");
    expect(hindiToIpa("बाज़ार")).toBe("baːzaːɾ");
    expect(hindiToIpa("हैं")).toBe("hɛ\u0303ː"); // combining tilde: the only nasal mark in Kokoro's vocabulary
    expect(hindiToIpa("माँ")).toBe("ma\u0303ː");
    expect(hindiToIpa("हिंदी")).toBe("hɪndiː");
    expect(hindiToIpa("संगीत")).toBe("səŋɡiːt");
  });
  it("reads numbers as Hindi words and keeps sentence punctuation", () => {
    expect(hindiNumber(42)).toBe("बयालीस");
    expect(hindiNumber(105)).toBe("एक सौ पाँच");
    expect(hindiToIpa("आज 42 शब्द।")).toBe("aːʤ bəjaːliːs ʃəbd.");
  });
  it("passes English words through for the English voice", () => {
    expect(hindiToChunks("'cat' में दिक्कत")).toEqual([
      { kind: "latin", text: "cat" },
      { kind: "hi", ipa: "me\u0303ː" },
      { kind: "hi", ipa: "dɪkkət" },
    ]);
  });
});
