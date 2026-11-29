// Perso-Arabic (Urdu) → Devanagari, approximate. Multilingual Whisper sometimes writes Hindi speech in Urdu
// script; for live highlighting a consonant-level transliteration plus the sound-alike key (scoring §1b) is
// enough to follow along. Never used for the final score (the server's Whisper writes Devanagari).
const MAP: Record<string, string> = {
  ب: "ब", پ: "प", ت: "त", ٹ: "ट", ث: "स", ج: "ज", چ: "च", ح: "ह", خ: "ख", د: "द", ڈ: "ड", ذ: "ज़", ر: "र",
  ڑ: "ड़", ز: "ज़", ژ: "झ", س: "स", ش: "श", ص: "स", ض: "ज़", ط: "त", ظ: "ज़", ع: "", غ: "ग़", ف: "फ़", ق: "क़",
  ک: "क", ك: "क", گ: "ग", ل: "ल", م: "म", ن: "न", ں: "ं", ہ: "ह", ه: "ह", ھ: "", ۃ: "त", ء: "",
};
const VOWEL_AFTER_CONSONANT: Record<string, string> = { ا: "ा", و: "ो", ی: "ी", ي: "ी", ے: "े", آ: "ा" };
const VOWEL_INITIAL: Record<string, string> = { ا: "अ", آ: "आ", و: "व", ی: "य", ي: "य", ے: "ए" };

/** Transliterate any Urdu-script runs in `text` to Devanagari; other characters pass through. */
export function toDevanagari(text: string): string {
  if (!/[؀-ۿ]/.test(text)) return text;
  let out = "";
  let prevConsonant = false;
  for (const ch of text) {
    if (ch in VOWEL_AFTER_CONSONANT) {
      out += prevConsonant ? VOWEL_AFTER_CONSONANT[ch] : VOWEL_INITIAL[ch];
      prevConsonant = !prevConsonant && (ch === "و" || ch === "ی" || ch === "ي");
    } else if (ch in MAP) {
      out += MAP[ch];
      prevConsonant = MAP[ch] !== "" && MAP[ch] !== "ं";
    } else if (/[ً-ٰٟ]/.test(ch)) {
      // harakat (short vowels) — usually absent; skip
    } else {
      out += ch;
      prevConsonant = false;
    }
  }
  return out;
}
