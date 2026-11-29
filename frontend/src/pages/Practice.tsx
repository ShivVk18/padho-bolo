// /practice — practise the child's difficult words, one at a time (Agent 3, contracts/routes.md).
import { useCallback, useMemo, useState } from "react";
import { useStartStory } from "@/components/learn/useStartStory";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Confetti } from "@/components/Confetti";
import { Owl } from "@/components/decor";
import { PracticeSession } from "@/components/learn/PracticeSession";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { BouncingDots, NoVoiceNote, Pill, SpeakerButton } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { chooseChecker, type PracticeChecker, type WordAttempt } from "@/lib/practiceEngine";
import { useLearnPractice } from "@/lib/practiceQueries";
import { invalidateAfterAttempt } from "@/lib/queryKeys";
import { readingLangOf } from "@/lib/service";
import { useApp } from "@/state/context";

export default function Practice({ checker: checkerOverride }: { checker?: PracticeChecker } = {}) {
  const { t } = useI18n();
  const { child, demo, mode } = useApp();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const story = useStartStory();
  const list = useLearnPractice(child);
  const lang = readingLangOf(child);

  // Snapshot the words once, so refetches after each result don't restart the session.
  const [words, setWords] = useState<string[] | null>(null);
  if (words === null && list.data) setWords(list.data.words.map((w) => w.word));

  const checker = useMemo(
    () => checkerOverride ?? chooseChecker({ demo, mode, childId: child?.id ?? 0, language: lang }),
    [checkerOverride, demo, mode, child?.id, lang],
  );

  const empty = words !== null && words.length === 0;
  const speak = empty ? t("learn_emptySpeak") : t("learn_practiceSpeak");
  useScreenMeta({ title: t("learn_practiceTitle"), speak });
  useSpeakOnEnter(words === null ? null : speak);

  const onAttempt = useCallback(
    (a: WordAttempt) => {
      if (a.result && child) invalidateAfterAttempt(queryClient, child.id);
    },
    [queryClient, child],
  );

  if (!child) return null;

  if (words === null) {
    if (list.isError) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <Owl mood="thinking" size={120} />
          <p role="alert" className="font-heading text-xl">
            {t("learn_loadError")}
          </p>
          <Pill onClick={() => void list.refetch()}>{t("learn_retry")}</Pill>
        </div>
      );
    }
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4" aria-busy="true">
        <Owl mood="thinking" size={120} />
        <BouncingDots />
        <p className="font-heading text-xl">{t("learn_loading")}</p>
      </div>
    );
  }

  if (empty) {
    return (
      <div className="flex flex-1 flex-col items-center gap-6 text-center" data-testid="practice-empty">
        <Confetti pieces={20} />
        <Owl mood="happy" size={160} />
        <h1 className="font-heading text-4xl font-bold">{t("learn_emptyTitle")}</h1>
        <SpeakerButton text={speak} />
        <NoVoiceNote text={speak} />
        <div className="mt-auto flex w-full flex-col gap-3">
          <Pill onClick={story.start} disabled={story.busy} icon={<span aria-hidden="true">📖</span>}>
            {t("learn_readStory")}
          </Pill>
          {story.failed && (
            <p role="alert" className="text-center text-muted">
              {t("learn_storyError")}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <h1 className="sr-only">{t("learn_practiceTitle")}</h1>
      <NoVoiceNote text={speak} />
      {checker.kind === "browser" && (
        <p role="note" className="rounded-card bg-soft px-4 py-3 text-center text-sm">
          📱 {t("learn_offlineNote")}
        </p>
      )}
      <PracticeSession
        words={words}
        language={lang}
        checker={checker}
        onAttempt={onAttempt}
        onReadStory={story.start}
        onHome={() => navigate("/home")}
      />
      {story.failed && (
        <p role="alert" className="text-center text-muted">
          {t("learn_storyError")}
        </p>
      )}
    </div>
  );
}
