// /home — the child's home: big read button, level path, today's suggestion (Agent 3, contracts/routes.md).
// No top bar here (the shell hides it), but useScreenMeta still provides the replay text.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "@/components/avatars/Avatar";
import { WavyUnderline } from "@/components/decor";
import { BigMicButton } from "@/components/learn/BigMic";
import { LevelPath } from "@/components/learn/LevelPath";
import { useStartStory } from "@/components/learn/useStartStory";
import { ReadingLangSwitch } from "@/components/ReadingLang";
import { ConnectionPill } from "@/components/shell/ConnectionPill";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { Sparkline } from "@/components/Sparkline";
import { NoVoiceNote, OwlSays, SpeakerButton } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { easierToday, noteLevel } from "@/lib/practice";
import { useLearnLevel, useLearnPractice } from "@/lib/practiceQueries";
import { useProgress } from "@/lib/queries";
import { readingLangOf } from "@/lib/service";
import { useApp } from "@/state/context";

export default function Home() {
  const { t } = useI18n();
  const { child, mode } = useApp();
  const story = useStartStory();
  const level = useLearnLevel(child);
  const practice = useLearnPractice(child);
  const progress = useProgress(child);
  const lang = readingLangOf(child);

  const nWords = practice.data?.words.length ?? 0;
  const plan = nWords > 0 ? t("learn_todayPlan", { n: Math.min(3, nWords) }) : t("learn_todayStory");
  const info = level.data;
  // Remembered per device; only ever used to say the gentle "आज आसान कहानी पढ़ेंगे".
  const [now] = useState(() => Date.now());
  const childId = child?.id;
  const levelNow = info?.level;
  const easier = childId !== undefined && levelNow !== undefined && easierToday(childId, lang, levelNow, now);
  useEffect(() => {
    if (childId !== undefined && levelNow !== undefined) noteLevel(childId, lang, levelNow);
  }, [childId, lang, levelNow]);

  const spoken = [t("homeSpeak"), easier ? t("learn_easierToday") : "", practice.isPending ? "" : plan]
    .filter(Boolean)
    .join(" ");
  useScreenMeta({ title: child?.name ?? t("learn_homeTitle"), speak: spoken });
  useSpeakOnEnter(practice.isPending && practice.fetchStatus !== "idle" ? null : spoken);

  if (!child) return null;
  const week = (progress.data?.attempts ?? []).filter((a) => now - new Date(a.started_at).getTime() < 7 * 864e5);

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex justify-end">
        <ConnectionPill />
      </div>
      <div className="flex items-center gap-3">
        <Link to="/children" aria-label={t("learn_switchChild", { name: child.name })} className="shrink-0 rounded-full">
          <Avatar id={child.avatar} size={72} label={t(`avatar_${child.avatar}` as "avatar_lion")} />
        </Link>
        <h1 className="flex-1 font-heading text-4xl font-bold">
          <WavyUnderline color="#F59E0B">{child.name}</WavyUnderline>
        </h1>
        <SpeakerButton text={spoken} />
      </div>

      <section aria-label={t("readingLanguage")} className="flex flex-col gap-2">
        <p className="px-2 font-heading text-base font-semibold text-muted">{t("readingLanguage")}</p>
        <ReadingLangSwitch />
      </section>

      {info && <LevelPath level={info.level} progress={info.progress_to_next} />}

      <OwlSays mood="idle" size={110}>
        {easier ? t("learn_easierToday") : t("homeBubble")}
      </OwlSays>
      <NoVoiceNote text={spoken} />

      <div className="flex flex-col items-center gap-2 py-2">
        <BigMicButton label={t("homeStart")} onClick={story.start} disabled={story.busy} />
        <p className="font-heading text-2xl font-semibold">{t("homeStart")}</p>
        {story.failed && (
          <p role="alert" className="text-center text-muted">
            {t("learn_storyError")}
          </p>
        )}
      </div>

      <Link
        to="/practice"
        data-testid="today-plan"
        aria-label={`${plan} — ${t("learn_todayPracticeAria")}`}
        className="flex min-h-16 items-center gap-3 rounded-card bg-sunshine/60 p-4 font-heading text-xl font-semibold shadow-card"
      >
        <span aria-hidden="true" className="text-3xl">
          ⭐
        </span>
        <span className="flex-1">{plan}</span>
        <span aria-hidden="true">➜</span>
      </Link>

      <Link
        to="/dashboard"
        className="mt-auto flex min-h-16 items-center justify-between gap-3 rounded-card bg-card p-4 shadow-card"
        aria-label={`${t("thisWeek")} — ${t("progress")}`}
      >
        <div>
          <p className="font-heading text-xl font-semibold">📈 {t("thisWeek")}</p>
          <p className="text-muted">{t("storiesCount", { n: week.length })}</p>
        </div>
        <Sparkline values={week.map((a) => a.cwpm)} />
      </Link>
      {mode === "browser" && (
        <p className="text-center text-sm text-muted">
          <span aria-hidden="true">📱</span> {t("savedOnPhone")}
        </p>
      )}
    </div>
  );
}
