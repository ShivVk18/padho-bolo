// Template feedback (browser fallback + English speech). Warm, simple, never "fail".
// Mirrors the backend Hindi template style. Numbers come from the deterministic scorer only.
import type { AttemptSummary, ReadingLanguage, ScoreResult } from "@contracts/types";

export interface FeedbackInput {
  name: string;
  result: Pick<ScoreResult, "cwpm" | "correct" | "difficult_words">;
  changeVsLast: number | null;
  /** Language of the story the child read (default "hi"). Mentioned when it differs from the spoken language. */
  readingLanguage?: ReadingLanguage;
}

const quoteHi = (ws: string[]) => ws.map((w) => `'${w}'`).join(" और ");

export function feedbackHi({ name, result, changeVsLast, readingLanguage = "hi" }: FeedbackInput): string {
  if (result.correct === 0) {
    return `आज ${name} की आवाज़ साफ़ सुनाई नहीं दी। कोई बात नहीं, चलिए फिर से कोशिश करते हैं।`;
  }
  const where = readingLanguage === "en" ? "अंग्रेज़ी की कहानी में " : "";
  const parts = [`आज ${name} ने ${where}${result.cwpm} शब्द प्रति मिनट सही पढ़े।`];
  if (changeVsLast === null) parts.push("यह पहली कहानी थी, शाबाश!");
  else if (changeVsLast > 0) parts.push(`कल से ${changeVsLast} ज़्यादा।`);
  else if (changeVsLast === 0) parts.push("पिछली बार जितना ही, बढ़िया।");
  else parts.push("आज थोड़ा कम रहा, कोई बात नहीं।");
  const hard = result.difficult_words.slice(0, 2);
  if (hard.length) parts.push(`${quoteHi(hard)} में दिक्कत हुई। कल इन्हें फिर पढ़ेंगे।`);
  else parts.push("सारे शब्द सही पढ़े, बहुत बढ़िया!");
  return parts.join(" ");
}

export function feedbackEn({ name, result, changeVsLast, readingLanguage = "hi" }: FeedbackInput): string {
  if (result.correct === 0) {
    return `We couldn't hear ${name} clearly today. That's okay, let's try again.`;
  }
  const where = readingLanguage === "hi" ? " in the Hindi story" : "";
  const parts = [`Today ${name} read ${result.cwpm} words per minute correctly${where}.`];
  if (changeVsLast === null) parts.push("This was the first story — well done!");
  else if (changeVsLast > 0) parts.push(`That's ${changeVsLast} more than last time.`);
  else if (changeVsLast === 0) parts.push("Same as last time — nice and steady.");
  else parts.push("A little less than last time, and that's okay.");
  const hard = result.difficult_words.slice(0, 2);
  if (hard.length) parts.push(`${hard.map((w) => `"${w}"`).join(" and ")} were tricky. We'll practise them again tomorrow.`);
  else parts.push("Every word was right — wonderful!");
  return parts.join(" ");
}

export function weeklySummary(
  lang: "hi" | "en",
  name: string,
  attempts: AttemptSummary[],
  now: Date = new Date(),
): string {
  const weekAgo = now.getTime() - 7 * 24 * 3600 * 1000;
  const week = attempts.filter((a) => new Date(a.started_at).getTime() >= weekAgo);
  if (!week.length) {
    return lang === "hi"
      ? `इस हफ़्ते ${name} ने अभी कोई कहानी नहीं पढ़ी। चलिए आज एक कहानी पढ़ते हैं।`
      : `${name} hasn't read a story this week yet. Let's read one today.`;
  }
  const first = week[0].cwpm;
  const last = week[week.length - 1].cwpm;
  const best = Math.max(...week.map((a) => a.cwpm));
  const diff = last - first;
  if (lang === "hi") {
    const trend =
      week.length < 2
        ? "रोज़ थोड़ा पढ़ने से और अच्छा होगा।"
        : diff > 0
          ? `हफ़्ते की शुरुआत से ${diff} शब्द ज़्यादा। बहुत अच्छा!`
          : diff === 0
            ? "हर बार एक जैसा अच्छा पढ़ा।"
            : "इस हफ़्ते थोड़ा ऊपर-नीचे रहा, रोज़ पढ़ने से और अच्छा होगा।";
    return `इस हफ़्ते ${name} ने ${week.length} ${week.length === 1 ? "कहानी पढ़ी" : "कहानियाँ पढ़ीं"}। सबसे अच्छा ${best} शब्द प्रति मिनट रहा। ${trend}`;
  }
  const trend =
    week.length < 2
      ? "Reading a little every day will help even more."
      : diff > 0
        ? `That's ${diff} more words than at the start of the week. Great!`
        : diff === 0
          ? "Steady and good every time."
          : "A few ups and downs — daily reading will help.";
  return `This week ${name} read ${week.length} ${week.length === 1 ? "story" : "stories"}. The best was ${best} words per minute. ${trend}`;
}
