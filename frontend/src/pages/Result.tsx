import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import type { AssessResult } from "@contracts/types";
import tokens from "@contracts/design-tokens.json";
import { Doodle, FloatingBadge, Owl } from "@/components/decor";
import { Confetti } from "@/components/Confetti";
import { LevelUpCelebration } from "@/components/learn/LevelUpCelebration";
import { ErrorState, QueryState, ScreenSkeleton } from "@/components/shell/QueryState";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { NoVoiceNote, OwlSays, Pill, SpeakerButton } from "@/components/ui";
import { Legend, WordMarks } from "@/components/WordMarks";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { feedbackEn } from "@/lib/feedback";
import { useAttempt, useProgress } from "@/lib/queries";
import { useApp } from "@/state/context";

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
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center" data-testid="result-empty">
        <Owl mood="idle" size={170} />
        <h1 className="font-heading text-3xl font-bold">{t("tryAgainTitle")}</h1>
        <p className="font-heading text-xl text-muted">{t("tryAgainBody")}</p>
        {startError !== null && <ErrorState compact error={startError} onRetry={() => void openStory(true)} />}
        <div className="flex w-full items-center gap-3">
          <SpeakerButton text={feedback} />
          <Pill className="flex-1" disabled={starting} onClick={() => void openStory(true)}>
            {t("tryAgainTitle")}
          </Pill>
        </div>
      </div>
    );
  }

  const improved = (result.change_vs_last ?? 0) > 0;
  const earlier = progress ? progress.attempts.filter((a) => a.attempt_id !== result.attempt_id) : [];
  const record = earlier.length > 0 && result.cwpm > Math.max(...earlier.map((a) => a.cwpm));
  const streak = progress?.streak_days ?? 0;
  const bandBg = tokens.band[result.band];
  const bandStrong = tokens.bandStrong[result.band];
  const levelUp = result.level_change?.direction === "up" ? result.level_change : null;

  return (
    <>
      {improved && <Confetti />}
      {levelUp && <LevelUpCelebration childName={child?.name ?? ""} level={levelUp.to} attemptId={attemptId} />}
      <div className="flex flex-1 flex-col gap-5" data-testid="result">
        <h1 className="sr-only">{t("nav_title_result")}</h1>
        <div className="relative mx-auto mt-2 flex h-[260px] w-full max-w-[340px] items-center justify-center">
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

        <OwlSays mood="happy" size={80}>
          <span className="text-base">{feedback}</span>
        </OwlSays>
        <NoVoiceNote text={feedback} />

        <section className="rounded-card bg-card p-5 shadow-card" aria-label={t("wordsCorrect", { n: result.correct, total: result.total })}>
          <p className="mb-2 font-heading text-lg font-semibold text-muted">
            {t("wordsCorrect", { n: result.correct, total: result.total })}
          </p>
          <WordMarks words={result.word_results} />
          <Legend />
        </section>

        {startError !== null && <ErrorState compact error={startError} onRetry={() => void openStory(false)} />}
        <div className="flex flex-col gap-3">
          <ListenAgain text={feedback} />
          <Pill
            className="w-full"
            disabled={starting || !child}
            icon={<span aria-hidden="true">📖</span>}
            onClick={() => void openStory(false)}
          >
            {t("nextStory")}
          </Pill>
          {result.difficult_words.length > 0 && (
            <Link
              to="/practice"
              className="flex min-h-16 items-center justify-center gap-2 rounded-full bg-card px-6 font-heading text-xl font-semibold shadow-card"
            >
              <span aria-hidden="true">⭐</span> {t("nav_result_practice")}
            </Link>
          )}
          <Link to="/dashboard" className="flex min-h-16 items-center justify-center font-heading text-lg text-muted underline">
            📈 {t("progress")}
          </Link>
        </div>
      </div>
    </>
  );
}

function ListenAgain({ text }: { text: string }) {
  const { t } = useI18n();
  const { say } = useApp();
  return (
    <Pill tone="periwinkle" className="w-full" icon={<span aria-hidden="true">🔊</span>} onClick={() => void say(text)}>
      {t("listenAgain")}
    </Pill>
  );
}
