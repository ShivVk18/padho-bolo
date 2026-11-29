# Padho Bolo — Scoring Specification (v2: Hindi + English)

Owned by LEAD. Python (`backend/app/scoring.py`) and TypeScript
(`frontend/src/lib/scoring.ts`) implementations MUST produce identical output for
every case in `scoring-fixtures.json`. Scores are deterministic code only — an LLM
never computes or alters any number here.

## Function signature

```
score(expected_text: str, recognised: list[RecognisedWord], grade: int = 2,
      duration_override_sec: float | None = None, language: "hi" | "en" = "hi") -> ScoreResult

RecognisedWord = { word: str, start: float, end: float, prob: float | null }
```

Python: `score(expected_text, recognised, grade=2, duration_override_sec=None, language="hi")`
returning a `dict` (or dataclass with `.to_dict()`) whose keys match the fixture.
TypeScript: `score(expectedText, recognised, { grade?, durationOverrideSec?, language? })`
returning an object with the **same snake_case keys** as the fixture.

The algorithm is the same for every language; `language` only selects the CWPM band table (§8).
Normalisation is script-aware by construction (the Devanagari rules are no-ops on Latin text).
Fixtures carry `language` (default `"hi"` if absent) and both implementations must pass all of them.

`ScoreResult` keys: `word_results, insertions, correct, total, cwpm, accuracy,
duration_sec, long_pauses, difficult_words, band`.

## 1. Normalisation  `normalise_word(s) -> str`

Applied to every token for *comparison only* (display text keeps the original form).

1. Unicode NFC.
2. Remove nukta U+093C (this makes ज़=ज, फ़=फ, ड़=ड, ढ़=ढ, क़=क, ख़=ख, ग़=ग — NFC
   decomposes the precomposed nukta letters U+0958–U+095F, so removing U+093C covers both forms).
3. Replace chandrabindu U+0901 with anusvara U+0902.
4. Remove ZWJ U+200D and ZWNJ U+200C.
5. Remove apostrophes `'` U+0027, `’` U+2019, `‘` U+2018, `ʼ` U+02BC (so "can't" == "cant" == "can’t").
6. Lowercase (affects Latin only).

## 1b. Sound-alike key  `phonetic_key(s) -> str`  (v3)

Speech recognisers write correctly read Hindi with predictable spelling/sound confusions. Measured on clean Hindi
speech (a perfect reader), Whisper `small` had only 63 % of words exactly right; with this key, 84 %. A word whose
sound-alike key matches counts as **correct** — the child is never blamed for the recogniser. A genuinely different
word (आम ↔ केला, घर ↔ घी) still does not match. Applied after `normalise_word`, Devanagari only (Latin unchanged):

1. NFC; ड़ / ढ़ (with or without the nukta, incl. U+095C/U+095D) → र  (पेड़ ≈ पेर, खिड़की ≈ खिरकी)
2. `normalise_word` (§1)
3. a nasal (ङ ञ ण न म) + halant before a stop (U+0915–U+092D, क…भ) is removed: सुन्दर ≈ सुंदर
4. remove anusvara ं, visarga ः, halant ्  (हैं ≈ है, तीस्री ≈ तीसरी)
5. aspirated → plain: ख→क घ→ग छ→च झ→ज ठ→ट ढ→ड थ→त ध→द फ→प भ→ब
6. retroflex → dental ट→त ड→द ण→न; श ष → स; व → ब
7. vowel signs ी→ि ू→ु ै→े ौ→ो; independent ई इ ए ऐ → य, ऊ→उ, औ→ओ  (गए ≈ गई ≈ गय)
8. collapse runs of the same character (अच्छी ≈ अची, बच्चे ≈ बचे)

## 2. Tokenisation  `tokenise(text) -> list[str]`

1. Replace every punctuation char with a space. Punctuation set:
   `। ॥ , . ? ! " ; : - – — ( ) [ ] “ ” …`
   (Apostrophes are NOT in this set: "can't" stays one word.)
2. Split on any whitespace (collapse runs).
3. Strip apostrophe characters (`' ’ ‘ ʼ`) from the start and end of each token (quote marks),
   keeping inner ones for display ("can't" stays "can't"; "‘hello’" becomes "hello").
4. Drop empty tokens.

Expected words: `tokenise(expected_text)`; for each token, `display` = the token
itself (original spelling, punctuation already removed) and `key` = `normalise_word(token)`.
Drop tokens whose key is empty.

Recognised words: for each input item, `tokenise(item.word)`; if it yields several
tokens, each becomes its own recognised word sharing the item's start/end/prob; if it
yields none, the item is dropped. `heard` = the token (punctuation removed, not
nukta-normalised). Order is preserved.

## 3. Alignment

Word-level Levenshtein between expected **sound-alike keys** `E[0..n)` and recognised sound-alike keys `R[0..m)` (§1b, v3).
Costs: match (keys equal) 0, substitution 1, deletion (expected word skipped) 1,
insertion (extra recognised word) 1.

`D[i][0] = i`, `D[0][j] = j`,
`D[i][j] = min(D[i-1][j-1] + (E[i-1]==R[j-1] ? 0 : 1), D[i-1][j] + 1, D[i][j-1] + 1)`.

**Backtrace (deterministic tie-break)** from `(n, m)` while `i > 0 or j > 0`:
1. if `i>0 && j>0 && D[i][j] == D[i-1][j-1] + cost(i,j)` → diagonal (match or substitution), `i--, j--`
2. else if `i>0 && D[i][j] == D[i-1][j] + 1` → expected word `i-1` **skipped**, `i--`
3. else → recognised word `j-1` is an **insertion**, `j--`

Each expected word gets exactly one status; `insertions` = number of insertion steps.

## 4. Word statuses

For each expected word in passage order:
- diagonal + keys equal **or sound-alike keys equal (§1b)** → `correct`, `heard` = recognised token
- diagonal + keys differ → `wrong`, `heard` = recognised token — **unless** rule 4a
- skipped → `skipped`, no `heard` field

4a. Near miss: substitution where the character-level Levenshtein distance between
the two *keys* (counted in Unicode code points) is ≤ 1 AND the expected key has
≥ 3 code points → `check` (keeps `heard`).

4b. Low confidence: a `correct` word whose recognised `prob` is not null and `< 0.5`
→ `check`. (Web Speech fallback supplies `prob: null`, so the rule is skipped there.)

`word_results` item: `{ word: display, status, heard? }`. `heard` is omitted
(not null) for skipped words.

`correct` = count of status `correct`. `total` = number of expected words.

## 5. Duration

- If `duration_override_sec` is given (client fallback: first recognition result →
  last final result via `performance.now()`), use it.
- Else if there are recognised words: `last.end - first.start` (recognised order,
  after tokenisation).
- Else `0`.

`duration_sec` in the output = that raw value rounded to 2 decimals.
For CWPM the effective duration is `max(duration_sec_raw, 3.0)`.

## 6. CWPM and accuracy

- `cwpm = floor(correct / (effective_duration / 60) + 0.5)` (half-up; do NOT use
  Python's banker's `round`).
- `accuracy = correct / total` rounded to 3 decimals (half-up: `floor(x*1000+0.5)/1000`);
  `0` when `total == 0`.

## 7. Long pauses

For consecutive recognised words `j, j+1` (recognised order): `gap = R[j+1].start - R[j].end`.
If `gap > 3.0`, record `{ before_word, gap_sec }` where `gap_sec` = gap rounded to 2
decimals and `before_word` is the display word of:
- the expected word aligned (diagonal) to recognised word `j+1`, or
- if `j+1` is an insertion, the first expected word that comes after it in the
  alignment (i.e. the next expected word aligned or skipped later in passage order).
If no such expected word exists, the pause is not recorded.

## 8. Bands

One constants table per language, configurable by grade. `(lo, hi)` means
`red` if cwpm < lo, `yellow` if lo ≤ cwpm < hi, `green` if cwpm ≥ hi.
```
BANDS = {
  "hi": { 1: (25, 45), 2: (25, 45), 3: (25, 45) },
  "en": { 1: (20, 40), 2: (30, 60), 3: (40, 80) },
}
```
Unknown language → `"hi"`. Unknown grade → grade 2 of that language.
(English thresholds are conservative starting points for Indian Class 1–3 learners of English
as a second language; they are configuration, not a research claim.)

## 9. Difficult words

Walk expected words in passage order; include the display word if its status is
`wrong`, `check` or `skipped`, OR it is the `before_word` of a long pause.
Deduplicate by display word (keep first occurrence), cap at 5.
