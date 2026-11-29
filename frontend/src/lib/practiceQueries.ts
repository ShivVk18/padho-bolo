// Learning-loop queries that also work offline and in demo mode (Agent 3).
// Keys extend qk.practice / qk.level with the data source, so invalidateAfterAttempt
// (prefix ["practice", childId] / ["level", childId]) refreshes them.
import { rememberLevel } from "./levelCache";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { Child, LevelInfo, PracticeList, ReadingLanguage } from "@contracts/types";
import { demoResult } from "@/data/demo";
import { useApp } from "@/state/context";
import { api } from "./api";
import { getDb } from "./db";
import { serverReachable } from "./mode";
import { practiceWordsFrom } from "./practice";
import { qk } from "./queryKeys";
import { LOCAL_CHILD_ID_BASE, readingLangOf } from "./service";

export type LearnSource = "server" | "local" | "demo";

export function useLearnSource(child: Child | null): LearnSource {
  const { demo, mode, health } = useApp();
  if (demo || mode === "demo") return "demo";
  if (child && child.id < LOCAL_CHILD_ID_BASE && serverReachable(health)) return "server";
  return "local";
}

export const DEMO_LEVEL = 2;
export const DEMO_PROGRESS = 1 / 3;

export async function localPracticeWords(childId: number, language: ReadingLanguage): Promise<PracticeList> {
  try {
    const rows = await getDb().attempts.where("child_id").equals(childId).toArray();
    const attempts = rows
      .filter((a) => (a.language ?? "hi") === language)
      .map((a) => ({ started_at: a.started_at, word_results: a.result.word_results ?? [], long_pauses: a.result.long_pauses ?? [] }));
    return { language, words: practiceWordsFrom(attempts) };
  } catch {
    return { language, words: [] };
  }
}

export function demoPracticeWords(language: ReadingLanguage): PracticeList {
  const words = demoResult(language).difficult_words.slice(0, 3);
  return { language, words: words.map((word) => ({ word, reason: "wrong" as const, times: 1 })) };
}

export function useLearnPractice(child: Child | null): UseQueryResult<PracticeList> {
  const source = useLearnSource(child);
  const lang = readingLangOf(child);
  return useQuery({
    queryKey: [...qk.practice(child?.id ?? 0, lang), source],
    queryFn: () =>
      source === "demo"
        ? demoPracticeWords(lang)
        : source === "server"
          ? api.practiceWords(child!.id, lang)
          : localPracticeWords(child!.id, lang),
    enabled: !!child,
  });
}

/** Level info; offline there is no level engine, so it is only shown when the server (or demo) answers. */
export function useLearnLevel(child: Child | null): UseQueryResult<LevelInfo> {
  const source = useLearnSource(child);
  const lang = readingLangOf(child);
  return useQuery({
    queryKey: [...qk.level(child?.id ?? 0, lang), source],
    queryFn: async (): Promise<LevelInfo> => {
      if (source === "server") {
        const info = await api.level(child!.id, lang);
        rememberLevel(child!.id, lang, info.level); // offline stories then match the level
        return info;
      }
      return {
        language: lang,
        grade: child!.grade,
        level: DEMO_LEVEL,
        max_level: 5,
        progress_to_next: DEMO_PROGRESS,
        rule_hi: "लगातार 3 कहानियाँ हरे रंग में और 90% सही पढ़ने पर अगला लेवल।",
        rule_en: "Read 3 stories in a row in the green band with 90% accuracy to reach the next level.",
      };
    },
    enabled: !!child && source !== "local",
  });
}
