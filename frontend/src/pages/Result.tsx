import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import type { Progress } from "@contracts/types";
import tokens from "@contracts/design-tokens.json";
import { Doodle, FloatingBadge, Owl } from "@/components/decor";
import { Confetti } from "@/components/Confetti";
import { Layout } from "@/components/Layout";
import { NoVoiceNote, OwlSays, Pill, SpeakerButton } from "@/components/ui";
import { Legend, WordMarks } from "@/components/WordMarks";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { feedbackEn } from "@/lib/feedback";
import { useApp } from "@/state/context";

export default function Result() {
  const { t, lang } = useI18n();
  const { result, child, backend } = useApp();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    if (!child || !result) return;
    let alive = true;
    backend
      .progress(child)
      .then((p) => alive && setProgress(p))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [child, result, backend]);

  const empty = !!result && result.correct === 0;
  const feedback =
    !result || !child
      ? ""
      : empty
        ? t("tryAgainSpeak")
        : lang === "hi"
          ? result.feedback_text_hi
          : (result.feedback_text_en ??
            feedbackEn({ name: child.name, result, changeVsLast: result.change_vs_last, readingLanguage: result.language }));
  useSpeakOnEnter(feedback);

  if (!result || !child) return <Navigate to="/" replace />;

  if (empty) {
    return (
      <Layout>
        <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center" data-testid="result-empty">
          <Owl mood="idle" size={170} />
          <h1 className="font-heading text-3xl font-bold">{t("tryAgainTitle")}</h1>
          <p className="font-heading text-xl text-muted">{t("tryAgainBody")}</p>
          <div className="flex w-full items-center gap-3">
            <SpeakerButton text={feedback} />
            <Pill className="flex-1" onClick={() => navigate("/read", { state: { keep: true } })}>
              {t("tryAgainTitle")}
            </Pill>
          </div>
        </div>
      </Layout>
    );
  }

  const improved = (result.change_vs_last ?? 0) > 0;
  const earlier = progress ? progress.attempts.filter((a) => a.attempt_id !== result.attempt_id) : [];
  const record = earlier.length > 0 && result.cwpm > Math.max(...earlier.map((a) => a.cwpm));
  const streak = progress?.streak_days ?? 0;
  const bandBg = tokens.band[result.band];
  const bandStrong = tokens.bandStrong[result.band];

  return (
    <Layout>
      {improved && <Confetti />}
      <div className="flex flex-1 flex-col gap-5">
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

        <div className="flex flex-col gap-3">
          <ListenAgain text={feedback} />
          <Pill
            className="w-full"
            icon={<span aria-hidden="true">📖</span>}
            onClick={() => navigate("/read")}
          >
            {t("nextStory")}
          </Pill>
          <Link to="/progress" className="flex min-h-16 items-center justify-center font-heading text-lg text-muted underline">
            📈 {t("progress")}
          </Link>
        </div>
      </div>
    </Layout>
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
