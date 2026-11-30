import { useState } from "react";
import { Link, useNavigate, useParams } from "@/lib/router";
import { motion, useReducedMotion } from "framer-motion";
import type { AssessResult } from "@contracts/types";
import tokens from "@contracts/design-tokens.json";
import { Doodle, FloatingBadge, Owl } from "@/components/decor";
import { Confetti } from "@/components/Confetti";
import { LevelUpCelebration } from "@/components/learn/LevelUpCelebration";
import { ErrorState, QueryState, ScreenSkeleton } from "@/components/app/shell/QueryState";
import { useScreenMeta } from "@/components/app/shell/screenMeta";
import { Card, CardTitle, EmptyState, ListenButton, PageContainer, PageHeader } from "@/components/page";
import { NoVoiceNote, OwlSays, Pill } from "@/components/ui";
import { Legend, WordMarks } from "@/components/WordMarks";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { feedbackEn } from "@/lib/feedback";
import { useAttempt, useProgress } from "@/lib/queries";
import { useApp } from "@/state/context";
import { Icon } from "@/components/Icon";

export default function Result() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const query = useAttempt(attemptId);
  return (
    <QueryState query={query} skeleton={<ResultLoading />}>
      {(result) => <ResultView result={result} attemptId={attemptId ?? String(result.attempt_id)} />}
    </QueryState>
  );
}

function ResultLoading() {
  const { t } = useI18n();
  useScreenMeta({ title: t("nav_title_result"), speak: t("nav_result_speak_loading") });
  return <ScreenSkeleton />;
}

function ResultView({ result, attemptId }: { result: AssessResult; attemptId: string }) {
  const { t, lang } = useI18n();
  const { child: selected, children, backend } = useApp();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const child = children?.find((k) => k.id === result.child_id) ?? selected;
  const progressQ = useProgress(child);
  const progress = progressQ.data;
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<unknown>(null);

  const empty = result.correct === 0;
  const feedback = empty
    ? t("tryAgainSpeak")
    : lang === "hi"
      ? result.feedback_text_hi
      : (result.feedback_text_en ??
        feedbackEn({ name: child?.name ?? "", result, changeVsLast: result.change_vs_last, readingLanguage: result.language }));
  useSpeakOnEnter(feedback);
  useScreenMeta({ title: t("nav_title_result"), speak: feedback });

  /** "Next story" and "try again" replace the result, so back goes home — never to a finished Read. */
  const openStory = async (sameStory: boolean) => {
    if (starting) return;
    setStartError(null);
    if (sameStory && result.passage_id) {
      navigate(`/read/${result.passage_id}`, { replace: true });
      return;
    }
    if (!child) return;
    setStarting(true);
    try {
      const p = await backend.nextPassage(child);
      navigate(`/read/${p.id}`, { replace: true });
    } catch (e) {
      setStartError(e);
      setStarting(false);
    }
  };

  if (empty) {
    return (
      <PageContainer data-testid="result-empty">
        <EmptyState
          illustration={<Owl mood="idle" size={200} />}
          title={t("tryAgainTitle")}
          subtitle={t("tryAgainBody")}
          actions={
            <>
              <Pill disabled={starting} onClick={() => void openStory(true)} icon={<span aria-hidden="true"><Icon name="retry" /></span>}>
                {t("tryAgainTitle")}
              </Pill>
              <ListenButton text={feedback} />
            </>
          }
        >
          {startError !== null && <ErrorState compact error={startError} onRetry={() => void openStory(true)} />}
        </EmptyState>
      </PageContainer>
    );
  }

  const improved = (result.change_vs_last ?? 0) > 0;
  const earlier = progress ? progress.attempts.filter((a) => a.attempt_id !== result.attempt_id) : [];
  const record = earlier.length > 0 && result.cwpm > Math.max(...earlier.map((a) => a.cwpm));
  const streak = progress?.streak_days ?? 0;
  const bandBg = tokens.band[result.band];
  const bandStrong = tokens.bandStrong[result.band];
  const levelUp = result.level_change?.direction === "up" ? result.level_change : null;
  const when = result.started_at
    ? new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(
        new Date(result.started_at),
      )
    : undefined;

  return (
    <>
      {improved && <Confetti />}
      {levelUp && <LevelUpCelebration childName={child?.name ?? ""} level={levelUp.to} attemptId={attemptId} />}
      <PageContainer data-testid="result">
        <PageHeader
          title={child ? t("web_result_title", { name: child.name }) : t("web_result_title_plain")}
          subtitle={when}
          actions={
            <>
              <ListenButton text={feedback} />
              <Pill disabled={starting || !child} icon={<span aria-hidden="true"><Icon name="book" /></span>} onClick={() => void openStory(false)}>
                {t("nextStory")}
              </Pill>
              {result.difficult_words.length > 0 && (
                <Link
                  to="/practice"
                  className="inline-flex min-h-16 items-center justify-center gap-2 rounded-full bg-card px-6 font-heading text-xl font-semibold shadow-card hover:bg-soft"
                >
                  <span aria-hidden="true"><Icon name="star" /></span> {t("nav_result_practice")}
                </Link>
              )}
            </>
          }
        />
        {startError !== null && <ErrorState compact error={startError} onRetry={() => void openStory(false)} />}

        <div className="grid gap-5 lg:grid-cols-12 lg:gap-6">
          <Card className="flex flex-col items-center gap-4 lg:col-span-5">
            <div className="relative flex h-[260px] w-full max-w-[340px] items-center justify-center">
              <motion.div
                initial={reduce ? false : { scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 160, damping: 14 }}
                className="flex h-[200px] w-[200px] flex-col items-center justify-center rounded-full"
                style={{ background: bandBg, boxShadow: `0 0 0 8px ${bandStrong}33, 0 8px 24px rgba(30,27,46,0.08)` }}
                data-testid="cwpm-circle"
                data-band={result.band}
              >
                <span className="font-heading text-7xl font-bold leading-none text-ink">{result.cwpm}</span>
                <span className="mt-1 font-heading text-lg font-semibold text-ink">{t("resultLabel")}</span>
              </motion.div>
              <div className="absolute left-0 top-2">
                {improved && <FloatingBadge color="#FAD565">{t("badgeMore", { n: result.change_vs_last ?? 0 })}</FloatingBadge>}
              </div>
              <div className="absolute right-0 top-10">
                {streak >= 2 && (
                  <FloatingBadge color="#FFFFFF" delay={0.4}>
                    {t("badgeStreak", { n: streak })}
                  </FloatingBadge>
                )}
              </div>
              <div className="absolute bottom-2 left-4">
                {record && (
                  <FloatingBadge color="#F4A7C0" delay={0.8}>
                    {t("badgeRecord")}
                  </FloatingBadge>
                )}
              </div>
              <Doodle type="sparkle" color="#8E9BFF" size={26} className="absolute bottom-8 right-6" />
              <Doodle type="star" color="#FAD565" size={22} className="absolute left-8 top-24" />
            </div>
            <dl className="grid w-full grid-cols-2 gap-3 text-center">
              <div className="rounded-2xl bg-soft p-3">
                <dt className="text-sm text-muted"><Icon name="checkCircle" /> {t("web_accuracy")}</dt>
                <dd className="font-heading text-2xl font-bold">{Math.round(result.accuracy * 100)}%</dd>
              </div>
              <div className="rounded-2xl bg-soft p-3">
                <dt className="text-sm text-muted"><Icon name="timer" /> {t("web_duration")}</dt>
                <dd className="font-heading text-2xl font-bold">{t("web_seconds", { n: Math.round(result.duration_sec) })}</dd>
              </div>
            </dl>
            <OwlSays mood="happy" size={80} className="w-full">
              <span className="text-base">{feedback}</span>
            </OwlSays>
            <NoVoiceNote text={feedback} />
          </Card>

          <Card className="lg:col-span-7" aria-label={t("wordsCorrect", { n: result.correct, total: result.total })}>
            <CardTitle icon={<Icon name="book" />}>{t("wordsCorrect", { n: result.correct, total: result.total })}</CardTitle>
            <WordMarks words={result.word_results} />
            <Legend />
          </Card>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:gap-6">
          <Card data-testid="result-difficult">
            <CardTitle icon={<Icon name="puzzle" />}>{t("web_difficult")}</CardTitle>
            {result.difficult_words.length ? (
              <>
                <ul className="flex flex-wrap gap-2">
                  {result.difficult_words.map((w) => (
                    <li key={w}>
                      <WordChip word={w} language={result.language} />
                    </li>
                  ))}
                </ul>
                <Link
                  to="/practice"
                  className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 font-heading text-lg font-semibold text-on-primary shadow-card hover:bg-primary-hover"
                >
                  <span aria-hidden="true"><Icon name="star" /></span> {t("web_practice_btn")}
                </Link>
              </>
            ) : (
              <p className="text-muted">{t("web_no_difficult")}</p>
            )}
          </Card>
          <Card data-testid="result-pauses">
            <CardTitle icon="⏸️">{t("web_pauses")}</CardTitle>
            {result.long_pauses.length ? (
              <ul className="flex flex-col gap-2">
                {result.long_pauses.map((p, i) => (
                  <li key={i} className="rounded-2xl bg-soft px-4 py-2.5 font-heading text-lg">
                    {t("web_pause_item", { word: p.before_word, sec: Math.round(p.gap_sec) })}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{t("web_no_pauses")}</p>
            )}
          </Card>
        </div>

        <Link to="/dashboard" className="flex min-h-12 items-center justify-center font-heading text-lg text-muted underline">
          <Icon name="trend" /> {t("progress")}
        </Link>
      </PageContainer>
    </>
  );
}

/** Tap a tricky word → hear it. */
function WordChip({ word, language }: { word: string; language: string }) {
  const { t } = useI18n();
  const { say } = useApp();
  return (
    <button
      type="button"
      lang={language}
      onClick={() => void say(word)}
      aria-label={t("web_hear_word", { word })}
      className="inline-flex min-h-12 items-center gap-2 rounded-full bg-band-yellow px-4 font-heading text-xl font-semibold shadow-[inset_0_0_0_2px_#B45309] hover:brightness-95"
    >
      <span aria-hidden="true"><Icon name="speaker" /></span> {word}
    </button>
  );
}
