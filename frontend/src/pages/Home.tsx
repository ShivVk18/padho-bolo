import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import type { AttemptSummary, Progress } from "@contracts/types";
import { Avatar } from "@/components/avatars/Avatar";
import { WavyUnderline } from "@/components/decor";
import { Layout } from "@/components/Layout";
import { ReadingLangSwitch } from "@/components/ReadingLang";
import { Sparkline } from "@/components/Sparkline";
import { MicIcon, NoVoiceNote, OwlSays, SpeakerButton } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";

export function BigMicButton({ onClick, label }: { onClick: () => void; label: string }) {
  const reduce = useReducedMotion();
  return (
    <div className="relative flex h-[168px] w-[168px] items-center justify-center">
      {!reduce && (
        <motion.span
          aria-hidden="true"
          className="absolute h-[120px] w-[120px] rounded-full bg-primary/40"
          animate={{ scale: [1, 1.38], opacity: [0.6, 0] }}
          transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
        />
      )}
      <span aria-hidden="true" className="absolute h-[144px] w-[144px] rounded-full bg-primary/15" />
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className="relative flex h-[120px] w-[120px] items-center justify-center rounded-full bg-primary text-on-primary shadow-[0_12px_28px_rgba(245,158,11,0.45)] transition hover:bg-primary-hover active:scale-95"
      >
        <MicIcon size={56} />
      </button>
    </div>
  );
}

export default function Home() {
  const { t } = useI18n();
  const { child, backend, mode } = useApp();
  const navigate = useNavigate();
  const [week, setWeek] = useState<AttemptSummary[]>([]);
  const spoken = t("homeSpeak");
  useSpeakOnEnter(spoken);

  useEffect(() => {
    if (!child) return;
    let alive = true;
    backend
      .progress(child)
      .then((p: Progress) => {
        const now = Date.now();
        if (alive) setWeek(p.attempts.filter((a) => now - new Date(a.started_at).getTime() < 7 * 864e5));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [child, backend]);

  if (!child) return null;
  const values = week.map((a) => a.cwpm);

  return (
    <Layout>
      <div className="flex flex-1 flex-col gap-6">
        <div className="flex items-center gap-3">
          <Avatar id={child.avatar} size={72} label={t(`avatar_${child.avatar}` as "avatar_lion")} />
          <h1 className="flex-1 font-heading text-4xl font-bold">
            <WavyUnderline color="#F59E0B">{child.name}</WavyUnderline>
          </h1>
          <SpeakerButton text={spoken} />
        </div>

        <section aria-label={t("readingLanguage")} className="flex flex-col gap-2">
          <p className="px-2 font-heading text-base font-semibold text-muted">{t("readingLanguage")}</p>
          <ReadingLangSwitch />
        </section>

        <OwlSays mood="idle" size={110}>
          {t("homeBubble")}
        </OwlSays>
        <NoVoiceNote text={spoken} />

        <div className="flex flex-col items-center gap-2 py-2">
          <BigMicButton label={t("homeStart")} onClick={() => navigate("/read")} />
          <p className="font-heading text-2xl font-semibold">{t("homeStart")}</p>
        </div>

        <Link
          to="/progress"
          className="mt-auto flex min-h-16 items-center justify-between gap-3 rounded-card bg-card p-4 shadow-card"
          aria-label={`${t("thisWeek")} — ${t("progress")}`}
        >
          <div>
            <p className="font-heading text-xl font-semibold">📈 {t("thisWeek")}</p>
            <p className="text-muted">{t("storiesCount", { n: week.length })}</p>
          </div>
          <Sparkline values={values} />
        </Link>
        {mode === "browser" && (
          <p className="text-center text-sm text-muted">
            <span aria-hidden="true">📱</span> {t("savedOnPhone")}
          </p>
        )}
      </div>
    </Layout>
  );
}
