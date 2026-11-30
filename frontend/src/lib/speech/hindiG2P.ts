// Hindi text → IPA phonemes for the Kokoro TTS model (its Hindi voices were trained on espeak-style IPA).
// Devanagari is close to phonetic, so a rule-based converter works well:
//  - consonants carry an inherent schwa (ə) unless a virama or a vowel sign follows;
//  - schwa deletion (Hindi syncope): the word-final schwa is dropped (kept after a cluster ending in र/य/व),
//    and a medial schwa in the context V C _ C V is dropped, scanning right to left (बचपन → bəʧpən);
//  - anusvara (ं) becomes a homorganic nasal before a stop, otherwise it nasalises the vowel; candrabindu
//    (ँ) nasalises; visarga (ः) is h; nukta letters map to their Persian/Urdu sounds;
//  - digits are read as Hindi number words (42 → बयालीस), so scores are spoken, not spelled.
// Only symbols in Kokoro's vocabulary are produced (e.g. ɦ is written h, च/ज as ʧ/ʤ).

const CONS: Record<string, string> = {
  क: "k", ख: "kʰ", ग: "ɡ", घ: "ɡʰ", ङ: "ŋ",
  च: "ʧ", छ: "ʧʰ", ज: "ʤ", झ: "ʤʰ", ञ: "ɲ",
  ट: "ʈ", ठ: "ʈʰ", ड: "ɖ", ढ: "ɖʰ", ण: "ɳ",
  त: "t", थ: "tʰ", द: "d", ध: "dʰ", न: "n",
  प: "p", फ: "pʰ", ब: "b", भ: "bʰ", म: "m",
  य: "j", र: "ɾ", ल: "l", ळ: "l", व: "ʋ",
  श: "ʃ", ष: "ʃ", स: "s", ह: "h",
};
// precomposed nukta letters
const NUKTA_PRE: Record<string, string> = { "क़": "q", "ख़": "x", "ग़": "ɣ", "ज़": "z", "ड़": "ɽ", "ढ़": "ɽʰ", "फ़": "f", "य़": "j" };
// base letter + U+093C nukta
const NUKTA: Record<string, string> = { क: "q", ख: "x", ग: "ɣ", ज: "z", ड: "ɽ", ढ: "ɽʰ", फ: "f", य: "j", र: "ɾ" };
const VOWELS: Record<string, string> = {
  अ: "ə", आ: "aː", इ: "ɪ", ई: "iː", उ: "ʊ", ऊ: "uː", ऋ: "ɾɪ", ए: "eː", ऐ: "ɛː", ओ: "oː", औ: "ɔː", ऑ: "ɒ", ऍ: "ɛ", ॲ: "ɛ",
};
const MATRAS: Record<string, string> = {
  "ा": "aː", "ि": "ɪ", "ी": "iː", "ु": "ʊ", "ू": "uː", "ृ": "ɾɪ", "े": "eː", "ै": "ɛː", "ो": "oː", "ौ": "ɔː", "ॉ": "ɒ", "ॅ": "ɛ",
};
const VIRAMA = "्";
const NUKTA_SIGN = "़";
const ANUSVARA = "ं";
const CANDRABINDU = "ँ";
const VISARGA = "ः";

type Seg = { t: "C"; p: string } | { t: "V"; p: string; schwa: boolean; nasal: "" | "anusvara" | "candra" };

/** Homorganic nasal for an anusvara before a stop, or null (→ nasalised vowel). */
function homorganic(next: string | undefined): string | null {
  if (!next) return null;
  if (/^(k|ɡ|q|x|ɣ)/.test(next)) return "ŋ";
  if (/^(ʧ|ʤ)/.test(next)) return "ɲ";
  if (/^(ʈ|ɖ)/.test(next)) return "ɳ";
  if (/^(t|d)/.test(next)) return "n";
  if (/^(p|b|f)/.test(next)) return "m";
  return null;
}

function segment(word: string): Seg[] {
  const segs: Seg[] = [];
  const chars = [...word.normalize("NFC")];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    let cons: string | undefined = NUKTA_PRE[ch] ?? CONS[ch];
    if (cons !== undefined) {
      if (chars[i + 1] === NUKTA_SIGN) {
        cons = NUKTA[ch] ?? cons;
        i++;
      }
      segs.push({ t: "C", p: cons });
      const nx = chars[i + 1];
      if (nx === VIRAMA) {
        i++;
        continue;
      }
      if (nx !== undefined && MATRAS[nx] !== undefined) {
        segs.push({ t: "V", p: MATRAS[nx], schwa: false, nasal: "" });
        i++;
      } else {
        segs.push({ t: "V", p: "ə", schwa: true, nasal: "" });
      }
      continue;
    }
    if (VOWELS[ch] !== undefined) {
      segs.push({ t: "V", p: VOWELS[ch], schwa: false, nasal: "" });
      continue;
    }
    const last = segs[segs.length - 1];
    if ((ch === ANUSVARA || ch === CANDRABINDU) && last?.t === "V") {
      last.nasal = ch === ANUSVARA ? "anusvara" : "candra";
      last.schwa = false; // a nasalised vowel is never deleted
      continue;
    }
    if (ch === VISARGA) {
      segs.push({ t: "C", p: "h" });
      continue;
    }
    // ZWJ / ZWNJ / unknown marks: ignore
  }
  return segs;
}

const isV = (s: Seg | undefined) => s?.t === "V";
const isC = (s: Seg | undefined) => s?.t === "C";

function deleteSchwas(segs: Seg[]): Seg[] {
  const vowels = segs.filter((s) => s.t === "V").length;
  // word-final schwa: dropped unless the word is a single syllable or ends in a consonant cluster
  const last = segs[segs.length - 1];
  if (last?.t === "V" && last.schwa && vowels > 1) {
    // ...kept only after a cluster ending in र/य/व (मित्र mɪtɾə, सत्य sətjə); शब्द → ʃəbd, दोस्त → doːst
    const prev = segs[segs.length - 2];
    const keep = isC(prev) && isC(segs[segs.length - 3]) && prev.t === "C" && /^(ɾ|j|ʋ)$/.test(prev.p);
    if (!keep) segs = segs.slice(0, -1);
  }
  // medial schwas, right to left: V C [ə] C V → V C C V
  for (let i = segs.length - 2; i >= 2; i--) {
    const s = segs[i];
    if (s.t !== "V" || !s.schwa) continue;
    if (isC(segs[i - 1]) && isV(segs[i - 2]) && isC(segs[i + 1]) && isV(segs[i + 2])) {
      segs = [...segs.slice(0, i), ...segs.slice(i + 1)];
    }
  }
  return segs;
}

function wordToIpa(word: string): string {
  const segs = deleteSchwas(segment(word));
  let out = "";
  segs.forEach((s, i) => {
    if (s.t === "C") {
      out += s.p;
      return;
    }
    const next = segs[i + 1];
    const nasalC = s.nasal === "anusvara" && next?.t === "C" ? homorganic(next.p) : null;
    if (nasalC) {
      out += s.p + nasalC;
    } else if (s.nasal) {
      // nasalised vowel: base + combining tilde (+ length mark after it)
      out += s.p.endsWith("ː") ? `${s.p.slice(0, -1)}̃ː` : `${s.p}̃`;
    } else {
      out += s.p;
    }
  });
  return out;
}

// ---------------------------------------------------------------- numbers
const UNITS = [
  "शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ",
  "दस", "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस",
  "बीस", "इक्कीस", "बाईस", "तेईस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस", "उनतीस",
  "तीस", "इकतीस", "बत्तीस", "तैंतीस", "चौंतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अड़तीस", "उनतालीस",
  "चालीस", "इकतालीस", "बयालीस", "तैंतालीस", "चवालीस", "पैंतालीस", "छियालीस", "सैंतालीस", "अड़तालीस", "उनचास",
  "पचास", "इक्यावन", "बावन", "तिरपन", "चौवन", "पचपन", "छप्पन", "सत्तावन", "अट्ठावन", "उनसठ",
  "साठ", "इकसठ", "बासठ", "तिरसठ", "चौंसठ", "पैंसठ", "छियासठ", "सड़सठ", "अड़सठ", "उनहत्तर",
  "सत्तर", "इकहत्तर", "बहत्तर", "तिहत्तर", "चौहत्तर", "पचहत्तर", "छिहत्तर", "सतहत्तर", "अठहत्तर", "उन्यासी",
  "अस्सी", "इक्यासी", "बयासी", "तिरासी", "चौरासी", "पचासी", "छियासी", "सत्तासी", "अट्ठासी", "नवासी",
  "नब्बे", "इक्यानबे", "बानबे", "तिरानबे", "चौरानबे", "पचानबे", "छियानबे", "सत्तानबे", "अट्ठानबे", "निन्यानबे",
];

/** 0 … 99 999 as Hindi words. */
export function hindiNumber(n: number): string {
  if (!Number.isFinite(n) || n < 0) return String(n);
  n = Math.floor(n);
  if (n < 100) return UNITS[n];
  const parts: string[] = [];
  const th = Math.floor(n / 1000);
  if (th > 0) {
    parts.push(`${hindiNumber(th)} हज़ार`);
    n %= 1000;
  }
  const h = Math.floor(n / 100);
  if (h > 0) {
    parts.push(`${UNITS[h]} सौ`);
    n %= 100;
  }
  if (n > 0) parts.push(UNITS[n]);
  return parts.join(" ");
}

const DEVA_DIGITS = "०१२३४५६७८९";

/** Replaces digits (Latin or Devanagari) with Hindi words; "%" → प्रतिशत. */
export function normaliseHindi(text: string): string {
  return text
    .replace(/[०-९]/g, (d) => String(DEVA_DIGITS.indexOf(d)))
    .replace(/(\d+)\s*%/g, (_, d) => `${hindiNumber(Number(d))} प्रतिशत`)
    .replace(/\d+/g, (d) => (d.length <= 5 ? hindiNumber(Number(d)) : d.split("").map((x) => UNITS[Number(x)]).join(" ")));
}

export type Chunk = { kind: "hi"; ipa: string } | { kind: "latin"; text: string } | { kind: "punct"; ipa: string };

const PUNCT: Record<string, string> = { "।": ".", "॥": ".", ".": ".", ",": ",", "?": "?", "!": "!", ";": ";", ":": ":", "—": "—", "–": "—", "-": "—", "…": "…" };

/**
 * Splits a Hindi message into phoneme chunks: Devanagari words become IPA; Latin words (English words
 * inside a Hindi message) are returned as text for the English phonemizer; punctuation is kept.
 */
export function hindiToChunks(text: string): Chunk[] {
  const out: Chunk[] = [];
  const tokens = normaliseHindi(text).match(/[\u0900-\u0963\u0966-\u097F\u200C\u200D]+|[A-Za-z]+(?:['’][A-Za-z]+)*|[\u0964\u0965.,?!;:—–…-]/g) ?? [];
  for (const tok of tokens) {
    if (PUNCT[tok]) out.push({ kind: "punct", ipa: PUNCT[tok] });
    else if (/^[ऀ-ॿ]/.test(tok)) {
      const ipa = wordToIpa(tok);
      if (ipa) out.push({ kind: "hi", ipa });
    } else if (/^[A-Za-z]/.test(tok)) out.push({ kind: "latin", text: tok });
  }
  return out;
}

/** Hindi text → IPA string (Latin words passed through `latin`, default: dropped). */
export function hindiToIpa(text: string, latin: (word: string) => string = () => ""): string {
  let s = "";
  for (const c of hindiToChunks(text)) {
    if (c.kind === "punct") s = s.replace(/ $/, "") + c.ipa + " ";
    else s += (c.kind === "hi" ? c.ipa : latin(c.text)) + " ";
  }
  return s.trim();
}
