// /practice — practise the child's difficult words, one at a time (Agent 3, contracts/routes.md).
import { useCallback, useMemo, useState } from "react";
import { useStartStory } from "@/components/learn/useStartStory";
import { useNavigate } from "@/lib/router";
import { useQueryClient } from "@tanstack/react-query";
import { Confetti } from "@/components/Confetti";
import { Owl } from "@/components/decor";
import { PracticeSession } from "@/components/learn/PracticeSession";
import { useScreenMeta } from "@/components/app/shell/screenMeta";
import { Doodle } from "@/components/decor";
import { Card, CardTitle, EmptyState, LevelChip, ListenButton, PageContainer, PageHeader } from "@/components/page";
import { BouncingDots, NoVoiceNote, Pill } from "@/components/ui";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { useDashboard, useNextPassage } from "@/lib/queries";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { chooseChecker, type PracticeChecker, type WordAttempt } from "@/lib/practiceEngine";
import { useLearnPractice } from "@/lib/practiceQueries";
import { invalidateAfterAttempt } from "@/lib/queryKeys";
import { readingLangOf } from "@/lib/service";
import { useApp } from "@/state/context";
import { Icon } from "@/components/Icon";

export default function Practice({ checker: checkerOverride }: { checker?: PracticeChecker } = {}) {
  const { t } = useI18n();
  const { child, demo, mode } = useApp();
  const tier = useBreakpoint();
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
        <PageContainer>
          <PageHeader title={t("web_practice_title")} srOnly={tier === "mobile"} />
          <Card className="mx-auto flex w-full max-w-[880px] flex-col items-center gap-5 text-center">
            <Owl mood="thinking" size={120} />
            <p role="alert" className="font-heading text-xl">
              {t("learn_loadError")}
            </p>
            <Pill onClick={() => void list.refetch()}>{t("learn_retry")}</Pill>
          </Card>
        </PageContainer>
      );
    }
    return (
      <PageContainer aria-busy="true">
        <PageHeader title={t("web_practice_title")} srOnly={tier === "mobile"} />
        <Card className="mx-auto flex w-full max-w-[880px] flex-col items-center gap-4">
          <Owl mood="thinking" size={120} />
          <BouncingDots />
          <p className="font-heading text-xl">{t("learn_loading")}</p>
        </Card>
      </PageContainer>
    );
  }

  if (empty) {
    return (
      <PageContainer data-testid="practice-empty">
        <Confetti pieces={20} />
        <EmptyState
          illustration={
            <div className="relative">
              <Owl mood="happy" size={tier === "mobile" ? 170 : 260} />
              <Doodle type="star" color="#FAD565" size={30} className="absolute -left-2 top-6" />
              <Doodle type="sparkle" color="#8E9BFF" size={28} className="absolute -right-1 top-2" />
            </div>
          }
          title={t("learn_emptyTitle")}
          subtitle={t("web_empty_sub", { name: child.name })}
          actions={
            <>
              <Pill onClick={story.start} disabled={story.busy} icon={<span aria-hidden="true"><Icon name="book" /></span>}>
                {t("learn_readStory")}
              </Pill>
              <ListenButton text={speak} />
            </>
          }
        >
          <NoVoiceNote text={speak} />
          {story.failed && (
            <p role="alert" className="text-muted">
              {t("learn_storyError")}
            </p>
          )}
        </EmptyState>
        <div className="mx-auto grid w-full max-w-[880px] gap-5 md:grid-cols-2">
          <MasteredCard />
          <NextSuggestion onRead={story.start} busy={story.busy} />
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader title={t("web_practice_title")} subtitle={t("learn_practiceSpeak")} srOnly={tier === "mobile"} />
      <NoVoiceNote text={speak} />
      {checker.kind === "browser" && (
        <p role="note" className="rounded-card bg-soft px-4 py-3 text-center text-sm">
          <Icon name="laptop" /> {t("learn_offlineNote")}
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
    </PageContainer>
  );
}

/** Recently mastered words (server dashboard data; hidden offline). */
function MasteredCard() {
  const { t } = useI18n();
  const { child } = useApp();
  const q = useDashboard(child);
  const words = (q.data?.difficult_words ?? []).filter((w) => w.mastered).map((w) => w.word);
  return (
    <Card data-testid="mastered-words">
      <CardTitle icon={<Icon name="medal" />}>{t("web_mastered")}</CardTitle>
      {words.length ? (
        <ul className="flex flex-wrap gap-2">
          {words.map((w) => (
            <li key={w} className="rounded-full bg-[#DCFCE7] px-4 py-1.5 font-heading text-lg font-semibold text-ink shadow-[inset_0_0_0_2px_#15803D]">
              <span aria-hidden="true"><Icon name="check" /></span> {w}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">{t("web_mastered_none")}</p>
      )}
    </Card>
  );
}

/** Next suggested story with level chip and a read link. */
function NextSuggestion({ onRead, busy }: { onRead: () => void; busy: boolean }) {
  const { t } = useI18n();
  const { child } = useApp();
  const q = useNextPassage(child);
  const p = q.data;
  return (
    <Card data-testid="next-suggestion">
      <CardTitle icon={<Icon name="book" />} action={p ? <LevelChip level={p.level ?? 1} /> : undefined}>
        {t("web_next_suggest")}
      </CardTitle>
      <p lang={p?.language ?? "hi"} className="line-clamp-2 font-reading text-lg leading-relaxed">
        {p ? p.text : t("web_story_loading")}
      </p>
      <button
        type="button"
        onClick={onRead}
        disabled={busy || !p}
        className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-full font-heading text-lg font-semibold text-[#92400E] underline-offset-4 hover:underline disabled:opacity-50"
      >
        {t("web_read_link")} <span aria-hidden="true"><Icon name="arrow" /></span>
      </button>
    </Card>
  );
}
