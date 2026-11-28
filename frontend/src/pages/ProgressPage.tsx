import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import type { Progress } from "@contracts/types";
import { Doodle } from "@/components/decor";
import { Layout } from "@/components/Layout";
import { ReadingLangSwitch } from "@/components/ReadingLang";
import { NoVoiceNote, OwlSays, Pill, SpeakerButton } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { weeklySummary } from "@/lib/feedback";
import { useApp } from "@/state/context";

interface Point {
  label: string;
  cwpm: number;
  record: boolean;
}

/** Marks a point as a record day when it beats every earlier attempt. */
function toPoints(p: Progress, lang: "hi" | "en"): Point[] {
  let best = -1;
  const fmt = new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short" });
  return p.attempts.map((a, i) => {
    const record = i > 0 && a.cwpm > best;
    best = Math.max(best, a.cwpm);
    return { label: fmt.format(new Date(a.started_at)), cwpm: a.cwpm, record };
  });
}

interface DotProps {
  cx?: number;
  cy?: number;
  payload?: Point;
  index?: number;
}

function ChartDot({ cx = 0, cy = 0, payload, index }: DotProps) {
  return (
    <g key={index}>
      <circle cx={cx} cy={cy} r={7} fill="#F59E0B" stroke="#fff" strokeWidth={3} />
      {payload?.record && (
        <g transform={`translate(${cx - 11}, ${cy - 36})`}>
          <Doodle type="star" color="#FAD565" size={22} />
        </g>
      )}
    </g>
  );
}

export default function ProgressPage() {
  const { t, lang } = useI18n();
  const { child, backend, say } = useApp();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [failed, setFailed] = useState(false);
  const spoken = child ? t("progressSpeak", { name: child.name }) : "";
  useSpeakOnEnter(spoken);

  useEffect(() => {
    if (!child) return;
    let alive = true;
    backend
      .progress(child)
      .then((p) => alive && setProgress(p))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [child, backend]);

  if (!child) return null;
  const points = progress ? toPoints(progress, lang) : [];
  const summary = progress
    ? lang === "hi"
      ? progress.weekly_summary_hi
      : (progress.weekly_summary_en ?? weeklySummary("en", child.name, progress.attempts))
    : "";

  return (
    <Layout>
      <div className="flex flex-1 flex-col gap-5">
        <div className="flex items-center gap-3">
          <h1 className="flex-1 font-heading text-3xl font-bold">{t("progressTitle", { name: child.name })}</h1>
          <SpeakerButton text={spoken} />
        </div>
        <NoVoiceNote text={spoken} />
        <ReadingLangSwitch />

        {failed && <p className="rounded-card bg-card p-4 font-heading text-lg">{t("errorGeneric")}</p>}

        {progress && progress.attempts.length === 0 && (
          <div className="flex flex-col gap-4">
            <OwlSays mood="happy">{t("noAttempts")}</OwlSays>
            <Link to="/read" className="flex min-h-16 items-center justify-center rounded-full bg-primary font-heading text-xl font-semibold text-on-primary shadow-card">
              📖 {t("homeStart")}
            </Link>
          </div>
        )}

        {progress && progress.attempts.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-card bg-card p-4 text-center shadow-card">
                <p className="font-heading text-4xl font-bold">⭐ {progress.best_cwpm}</p>
                <p className="text-muted">{t("best")}</p>
              </div>
              <div className="rounded-card bg-card p-4 text-center shadow-card">
                <p className="font-heading text-4xl font-bold">🔥 {progress.streak_days}</p>
                <p className="text-muted">{t("streak")}</p>
              </div>
            </div>

            <figure className="rounded-card bg-card p-4 shadow-card" aria-label={t("chartLabel")}>
              <figcaption className="mb-2 font-heading text-lg font-semibold text-muted">{t("chartLabel")}</figcaption>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={points} margin={{ top: 36, right: 16, bottom: 4, left: -18 }}>
                    <CartesianGrid stroke="#F7EFE4" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#6B6880", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "#6B6880", fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Line
                      type="monotone"
                      dataKey="cwpm"
                      stroke="#8E9BFF"
                      strokeWidth={4}
                      dot={(props: DotProps) => <ChartDot {...props} key={props.index} />}
                      activeDot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <ul className="sr-only">
                {points.map((p, i) => (
                  <li key={i}>
                    {p.label}: {p.cwpm} {t("resultLabel")}
                    {p.record ? ` (${t("recordDay")})` : ""}
                  </li>
                ))}
              </ul>
            </figure>

            <Pill className="w-full py-4 text-2xl" icon={<span aria-hidden="true">🔊</span>} onClick={() => void say(summary)}>
              {t("weekButton")}
            </Pill>
            <NoVoiceNote text={summary} />
          </>
        )}
      </div>
    </Layout>
  );
}
