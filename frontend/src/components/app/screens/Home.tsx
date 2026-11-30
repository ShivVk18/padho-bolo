import type { ReactNode } from "react";
// /home — the child's home (Agent 3 logic; responsive web layout).
// Phone: no top bar (the page header carries the avatar + connection pill), big round mic button.
// Desktop: 8+4 hero + today's goal · 4+4+4 tiles · recent reading table.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "@/lib/router";
import type { Band } from "@contracts/types";
import { Avatar } from "@/components/avatars/Avatar";
import { BigMicButton } from "@/components/learn/BigMic";
import { LevelPath } from "@/components/learn/LevelPath";
import { useStartStory } from "@/components/learn/useStartStory";
import { BandChip, Card, CardTitle, LevelChip, ListenButton, PageContainer, PageHeader, StatTile } from "@/components/page";
import { ReadingLangSwitch } from "@/components/ReadingLang";
import { ConnectionPill } from "@/components/app/shell/ConnectionPill";
import { useScreenMeta } from "@/components/app/shell/screenMeta";
import { Sparkline } from "@/components/Sparkline";
import { MicIcon, NoVoiceNote, OwlSays, Pill } from "@/components/ui";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { cx } from "@/lib/cx";
import { easierToday, noteLevel } from "@/lib/practice";
import { useLearnLevel, useLearnPractice } from "@/lib/practiceQueries";
import { useDashboard, useNextPassage, useProgress } from "@/lib/queries";
import { readingLangOf } from "@/lib/service";
import { useApp } from "@/state/context";
import { useBrowserAI } from "@/lib/browserAI";
import { createStory } from "@/lib/localStory";
import { aiAvailable } from "@/lib/ai/client";
import { Icon } from "@/components/Icon";

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export default function Home() {
  const { t } = useI18n();
  const { child, mode } = useApp();
  const tier = useBreakpoint();
  const phone = tier === "mobile";
  const story = useStartStory();
  const level = useLearnLevel(child);
  const practice = useLearnPractice(child);
  const progress = useProgress(child);
  const next = useNextPassage(child);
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
  const attempts = progress.data?.attempts ?? [];
  const week = attempts.filter((a) => now - new Date(a.started_at).getTime() < 7 * 864e5);
  const latest = attempts.length ? attempts[attempts.length - 1] : null;
  const readToday = attempts.some((a) => sameDay(new Date(a.started_at), new Date(now)));
  const streak = progress.data?.streak_days ?? 0;

  return (
    <PageContainer>
      <PageHeader
        title={t("web_home_hello")}
        subtitle={t("web_home_sub", { name: child.name })}
        leading={
          <Link to="/children" aria-label={t("learn_switchChild", { name: child.name })} className="shrink-0 rounded-full">
            <Avatar id={child.avatar} size={phone ? 64 : 72} label={t(`avatar_${child.avatar}` as "avatar_lion")} />
          </Link>
        }
        actions={phone ? <ConnectionPill /> : undefined}
      />

      <div className="grid gap-5 lg:grid-cols-12 lg:gap-6">
        {/* Hero: owl + today's story + read / listen */}
        <Card className="relative flex flex-col gap-5 overflow-hidden lg:col-span-8" data-testid="home-hero">
          <OwlSays mood="idle" size={phone ? 100 : 130}>
            {easier ? t("learn_easierToday") : t("homeBubble")}
          </OwlSays>
          <div className="rounded-2xl bg-soft p-4">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <p className="font-heading text-base font-semibold text-muted"><Icon name="book" /> {t("web_today_story")}</p>
              {next.data && <LevelChip level={next.data.level ?? 1} />}
            </div>
            <p lang={next.data?.language ?? lang} className="line-clamp-2 font-reading text-xl leading-relaxed">
              {next.data ? next.data.text : t("web_story_loading")}
            </p>
          </div>
          <NoVoiceNote text={spoken} />
          {phone ? (
            <div className="flex flex-col items-center gap-2">
              <BigMicButton label={t("homeStart")} onClick={story.start} disabled={story.busy} />
              <p className="font-heading text-2xl font-semibold">{t("homeStart")}</p>
              <ListenButton text={spoken} className="w-full" />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Pill
                className="min-h-[72px] px-9 text-2xl"
                onClick={story.start}
                disabled={story.busy}
                icon={<MicIcon size={34} />}
                aria-label={t("homeStart")}
              >
                {t("homeStart")}
              </Pill>
              <ListenButton text={spoken} />
            </div>
          )}
          {story.failed && (
            <p role="alert" className="text-muted">
              {t("learn_storyError")}
            </p>
          )}
          <AIStoryButton />
          <section aria-label={t("readingLanguage")} className="flex flex-col gap-2 border-t border-soft pt-4">
            <p className="font-heading text-base font-semibold text-muted">{t("readingLanguage")}</p>
            <ReadingLangSwitch />
          </section>
        </Card>

        {/* Today's goal */}
        <Card className="flex flex-col lg:col-span-4 lg:self-start" data-testid="today-goal">
          <CardTitle icon={<Icon name="target" />}>{t("web_goal_title")}</CardTitle>
          <ul className="flex flex-col gap-3">
            <GoalRow done={readToday} icon={<Icon name="book" />} label={t("web_goal_story")} />
            <GoalRow
              done={!practice.isPending && nWords === 0}
              icon={<Icon name="star" />}
              label={nWords > 0 ? t("web_goal_words", { n: Math.min(3, nWords) }) : t("web_goal_no_words")}
            />
          </ul>
          <Link
            to="/practice"
            data-testid="today-plan"
            aria-label={`${plan} — ${t("learn_todayPracticeAria")}`}
            className="mt-4 flex min-h-16 items-center gap-3 rounded-card bg-sunshine/60 p-4 font-heading text-xl font-semibold transition hover:brightness-95"
          >
            <span aria-hidden="true" className="text-3xl">
              <Icon name="star" />
            </span>
            <span className="flex-1">{plan}</span>
            <span aria-hidden="true"><Icon name="arrow" /></span>
          </Link>
        </Card>
      </div>

      <div className="grid gap-5 md:grid-cols-3 lg:gap-6">
        <StatTile
          icon={<Icon name="zap" />}
          value={latest ? latest.cwpm : "—"}
          label={t("web_latest_wpm")}
          sub={t("web_wpm_unit")}
          testId="tile-wpm"
        >
          <Link to="/dashboard" aria-label={`${t("thisWeek")} — ${t("progress")}`} className="mt-auto block rounded-xl">
            <Sparkline values={week.map((a) => a.cwpm)} />
          </Link>
        </StatTile>
        <StatTile icon={<Icon name="flame" />} value={streak} label={t("web_streak")} sub={t("web_streak_unit")} testId="tile-streak">
          <p className="text-muted">{t("storiesCount", { n: week.length })}</p>
        </StatTile>
        <Card className="flex flex-col gap-3" data-testid="tile-level">
          <CardTitle icon={<Icon name="steps" />}>{t("web_level")}</CardTitle>
          {info ? <LevelPath level={info.level} progress={info.progress_to_next} compact /> : <p className="text-muted">—</p>}
        </Card>
      </div>

      <RecentReading />

      {mode === "browser" && (
        <p className="text-center text-sm text-muted">
          <span aria-hidden="true"><Icon name="laptop" /></span> {t("savedOnPhone")}
        </p>
      )}
    </PageContainer>
  );
}

/** A brand-new story with the child's practice words: Gemini (server route) or the open LLM in this browser. */
function AIStoryButton() {
  const { t } = useI18n();
  const { child, connection, say } = useApp();
  const navigate = useNavigate();
  const llm = useBrowserAI((s) => s.llm);
  const [busy, setBusy] = useState(false);
  const [serverAI, setServerAI] = useState(false);
  useEffect(() => {
    let alive = true;
    void aiAvailable().then((ok) => alive && setServerAI(ok));
    return () => {
      alive = false;
    };
  }, []);
  if ((llm !== "ready" && !serverAI) || !child || connection === "demo") return null;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        void say(t("ai_writing"));
        try {
          const p = await createStory(child);
          navigate(`/read/${p.id}`);
        } catch {
          void say(t("ai_story_failed"));
          setBusy(false);
        }
      }}
      className="inline-flex min-h-14 items-center gap-2 self-start rounded-full border-2 border-periwinkle bg-[#EEF0FF] px-6 font-heading text-lg font-semibold hover:brightness-95 disabled:opacity-60"
      data-testid="ai-story"
    >
      <span aria-hidden="true"><Icon name="sparkles" /></span> {busy ? t("ai_writing") : t("ai_new_story")}
    </button>
  );
}

function GoalRow({ done, icon, label }: { done: boolean; icon: ReactNode; label: string }) {
  const { t } = useI18n();
  return (
    <li className={cx("flex min-h-14 items-center gap-3 rounded-2xl px-3", done ? "bg-[#DCFCE7]" : "bg-soft")}>
      <span aria-hidden="true" className="text-2xl">
        {icon}
      </span>
      <span className="flex-1 font-heading text-lg font-semibold">{label}</span>
      <span
        className={cx(
          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold",
          done ? "bg-white text-[#15803D]" : "bg-white text-muted",
        )}
      >
        <span aria-hidden="true">{done ? "✓" : "○"}</span> {done ? t("web_goal_done") : t("web_goal_todo")}
      </span>
    </li>
  );
}

interface Row {
  id: number;
  date: string;
  passage: string;
  cwpm: number;
  accuracy: number;
  band: Band;
}

/** Recent attempts: server dashboard rows (with story preview), else the engine's progress list. */
function RecentReading() {
  const { t, lang } = useI18n();
  const { child } = useApp();
  const navigate = useNavigate();
  const dash = useDashboard(child);
  const progress = useProgress(child);
  const fmt = new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short" });
  const rows: Row[] = dash.data
    ? dash.data.recent_attempts.map((a) => ({
        id: a.attempt_id,
        date: a.date,
        passage: a.passage_preview,
        cwpm: a.cwpm,
        accuracy: a.accuracy,
        band: a.band,
      }))
    : [...(progress.data?.attempts ?? [])]
        .reverse()
        .slice(0, 5)
        .map((a) => ({ id: a.attempt_id, date: a.started_at, passage: "", cwpm: a.cwpm, accuracy: a.accuracy, band: a.band }));

  return (
    <Card data-testid="home-recent">
      <CardTitle icon={<Icon name="history" />}>{t("web_recent")}</CardTitle>
      {rows.length === 0 ? (
        <p className="text-muted">{t("web_no_attempts")}</p>
      ) : (
        <>
          <table className="hidden w-full border-separate border-spacing-y-1 text-left md:table">
            <thead className="text-sm text-muted">
              <tr>
                <th className="px-3 py-2 font-semibold">{t("web_col_date")}</th>
                <th className="px-3 py-2 font-semibold">{t("web_col_passage")}</th>
                <th className="px-3 py-2 text-right font-semibold">{t("web_col_wpm")}</th>
                <th className="px-3 py-2 text-right font-semibold">{t("web_col_acc")}</th>
                <th className="px-3 py-2 font-semibold">{t("web_col_band")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const date = fmt.format(new Date(r.date));
                return (
                  <tr
                    key={r.id}
                    onClick={() => navigate(`/result/${r.id}`)}
                    className="cursor-pointer bg-soft/50 transition hover:bg-soft"
                  >
                    <td className="rounded-l-xl px-3 py-2.5">
                      <Link to={`/result/${r.id}`} aria-label={t("web_open_result", { date })} className="font-semibold underline-offset-4 hover:underline">
                        {date}
                      </Link>
                    </td>
                    <td className="max-w-[28rem] truncate px-3 py-2.5 font-reading">{r.passage || "—"}</td>
                    <td className="px-3 py-2.5 text-right font-heading text-lg font-bold">{r.cwpm}</td>
                    <td className="px-3 py-2.5 text-right">{Math.round(r.accuracy * 100)}%</td>
                    <td className="rounded-r-xl px-3 py-2.5">
                      <BandChip band={r.band} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((r) => {
              const date = fmt.format(new Date(r.date));
              return (
                <li key={r.id}>
                  <Link
                    to={`/result/${r.id}`}
                    aria-label={t("web_open_result", { date })}
                    className="flex min-h-14 items-center gap-3 rounded-2xl bg-soft/60 px-3 py-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{date}</span>
                      {r.passage && <span className="block truncate font-reading text-sm text-muted">{r.passage}</span>}
                    </span>
                    <span className="font-heading text-xl font-bold">{r.cwpm}</span>
                    <BandChip band={r.band} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}
