// One practice session: word by word, 3 tries each, then an end screen (Agent 3).
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { ReadingLanguage } from "@contracts/types";
import { Confetti } from "@/components/Confetti";
import { Owl } from "@/components/decor";
import { Card, ListenButton } from "@/components/page";
import { cx } from "@/lib/cx";
import { BouncingDots, OwlSays, Pill, SoundWave, StopIcon } from "@/components/ui";
import { useI18n } from "@/i18n";
import { initPractice, MAX_TRIES, practiceReducer, starsEarned } from "@/lib/practice";
import { speakWord, type PracticeChecker, type WordAttempt, type WordCapture } from "@/lib/practiceEngine";
import { speaker } from "@/lib/tts";
import { useApp } from "@/state/context";
import { BigMicButton, ProgressDots } from "./BigMic";
import { Icon } from "@/components/Icon";

export interface PracticeSessionProps {
  words: string[];
  language: ReadingLanguage;
  checker: PracticeChecker;
  onReadStory: () => void;
  onHome: () => void;
  /** after every verdict (the page invalidates queries for server results) */
  onAttempt?: (a: WordAttempt) => void;
  /** disables the "सुनो" speech (tests) */
  speakWords?: boolean;
}

export function PracticeSession({ words, language, checker, onReadStory, onHome, onAttempt, speakWords = true }: PracticeSessionProps) {
  const { t } = useI18n();
  const { say, prefs } = useApp();
  const reduce = useReducedMotion();
  const [s, dispatch] = useReducer(practiceReducer, words, initPractice);
  const [level, setLevel] = useState(0);
  const capture = useRef<WordCapture | null>(null);
  const word = s.words[s.index] ?? "";

  // "सुनो: {word}" (slow) whenever a word starts or is replayed.
  useEffect(() => {
    if (s.phase !== "listen") return;
    let alive = true;
    const go = speakWords ? speakWord(t("learn_listen"), word, prefs.lang, language) : Promise.resolve();
    void go.then(() => alive && dispatch({ type: "listened" }));
    return () => {
      alive = false;
    };
  }, [s.phase, s.index, word, speakWords, t, prefs.lang, language]);

  // Spoken feedback for each verdict and the end screen.
  const stars = starsEarned(s);
  useEffect(() => {
    const text =
      s.phase === "correct"
        ? t("learn_correct", { word })
        : s.phase === "retry"
          ? t("learn_tryAgain")
          : s.phase === "moveOn"
            ? t("learn_moveOn")
            : s.phase === "done"
              ? t("learn_doneSpeak", { n: s.words.length, m: stars })
              : s.error === "mic_denied"
                ? t("learn_micDenied")
                : s.error
                  ? t("learn_checkError")
                  : null;
    if (text) void say(text);
  }, [s.phase, s.error, s.tries, word, stars, s.words.length, say, t]);

  // Stop the mic when leaving the screen.
  useEffect(() => () => capture.current?.cancel(), []);

  const record = useCallback(() => {
    speaker.cancel();
    dispatch({ type: "record" });
    const c = checker.start(word, setLevel);
    capture.current = c;
    void c.recorded.then(() => dispatch({ type: "check" }));
    c.done.then(
      (r) => {
        if (capture.current !== c) return;
        capture.current = null;
        dispatch({ type: "result", correct: r.correct, heard: r.heard });
        onAttempt?.(r);
      },
      (e: unknown) => {
        if (capture.current !== c) return;
        capture.current = null;
        dispatch({ type: "error", error: e instanceof Error ? e.message : "check_failed" });
      },
    );
  }, [checker, word, onAttempt]);

  if (s.phase === "done") {
    return (
      <Card className="mx-auto flex w-full max-w-[880px] flex-col items-center gap-5 text-center" data-testid="practice-done">
        {stars > 0 && <Confetti pieces={24} />}
        <Owl mood="happy" size={150} />
        <h1 className="font-heading text-4xl font-bold">{t("learn_doneTitle")}</h1>
        <p className="text-5xl tracking-wider" role="img" aria-label={t("learn_doneStars", { m: stars })} data-stars={stars}>
          {s.words.map((_, i) => (i < stars ? "⭐" : "☆")).join("")}
        </p>
        <p className="font-heading text-xl">{t("learn_doneSpeak", { n: s.words.length, m: stars })}</p>
        <div className="flex w-full flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
          <Pill onClick={onReadStory} icon={<span aria-hidden="true"><Icon name="book" /></span>}>
            {t("learn_readStory")}
          </Pill>
          <ListenButton text={t("learn_doneSpeak", { n: s.words.length, m: stars })} />
          <Pill tone="soft" onClick={onHome} icon={<span aria-hidden="true"><Icon name="home" /></span>}>
            {t("learn_home")}
          </Pill>
        </div>
      </Card>
    );
  }

  const busy = s.phase === "recording" || s.phase === "checking";
  const canSpeak = checker.kind !== "none";
  return (
    <div className="grid gap-6 lg:grid-cols-12" data-testid="practice-session" data-phase={s.phase}>
    <div className="flex min-w-0 flex-col items-center gap-5 lg:col-span-7">
      <ProgressDots
        outcomes={s.outcomes}
        index={s.index}
        label={t("learn_progressDots", { done: s.outcomes.filter(Boolean).length, total: s.words.length })}
      />
      <p className="text-sm text-muted">
        {t("learn_wordOf", { n: s.index + 1, total: s.words.length })}
        {canSpeak && s.tries > 0 && s.phase !== "correct" && s.phase !== "moveOn" ? ` · ${t("learn_triesLeft", { n: Math.min(MAX_TRIES, s.tries + 1) })}` : ""}
      </p>

      <motion.div
        key={s.index}
        initial={reduce ? false : { scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className={[
          "relative flex w-full flex-col items-center gap-3 rounded-card bg-card px-4 py-8 shadow-card lg:py-12",
          s.phase === "correct" && "ring-4 ring-correct",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <p lang={language} className="font-heading text-[48px] font-bold leading-tight lg:text-[68px]" data-testid="practice-word">
          {word}
        </p>
        <button
          type="button"
          onClick={() => dispatch({ type: "replay" })}
          disabled={busy}
          aria-label={`${t("learn_listenAgain")}: ${word}`}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-soft px-5 font-heading text-lg disabled:opacity-50"
        >
          <span aria-hidden="true"><Icon name="speaker" /></span> {t("learn_listenAgain")}
        </button>
        {s.phase === "correct" && (
          <motion.span
            data-testid="tick"
            aria-hidden="true"
            initial={reduce ? false : { scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 300, damping: 12 }}
            className="absolute -right-2 -top-4 flex h-20 w-20 items-center justify-center rounded-full bg-[#15803D] text-5xl text-white shadow-card"
          >
            <Icon name="check" />
          </motion.span>
        )}
      </motion.div>

      {s.phase === "correct" && (
        <>
          <OwlSays mood="happy" size={100}>
            {t("learn_correct", { word })}
          </OwlSays>
          <Pill tone="green" onClick={() => dispatch({ type: "next" })} className="w-full" icon={<span aria-hidden="true"><Icon name="arrow" /></span>}>
            {s.index + 1 >= s.words.length ? t("learn_finish") : t("learn_next")}
          </Pill>
        </>
      )}

      {s.phase === "moveOn" && (
        <>
          <OwlSays mood="idle" size={100}>
            {t("learn_moveOn")}
          </OwlSays>
          <Pill onClick={() => dispatch({ type: "next" })} className="w-full" icon={<span aria-hidden="true"><Icon name="arrow" /></span>}>
            {s.index + 1 >= s.words.length ? t("learn_finish") : t("learn_next")}
          </Pill>
        </>
      )}

      {(s.phase === "listen" || s.phase === "ready" || s.phase === "retry") && canSpeak && (
        <>
          {s.phase === "retry" && (
            <OwlSays mood="idle" size={90}>
              <span className="font-semibold">{t("learn_tryAgainShort")}!</span> {t("learn_tryAgain")}
            </OwlSays>
          )}
          {s.error && (
            <p role="alert" className="rounded-card bg-band-yellow px-4 py-3 text-center font-heading text-lg">
              {s.error === "mic_denied" ? t("learn_micDenied") : t("learn_checkError")}
            </p>
          )}
          <div className="flex flex-col items-center gap-1">
            <BigMicButton label={t("learn_sayAria")} onClick={record} />
            <p className="font-heading text-2xl font-semibold"><Icon name="mic" /> {t("learn_say")}</p>
          </div>
        </>
      )}

      {s.phase === "recording" && (
        <div className="flex flex-col items-center gap-3" aria-live="polite">
          <Owl mood="listening" size={90} />
          <SoundWave level={checker.kind === "server" ? level : undefined} />
          <p className="font-heading text-xl">{t("learn_listening")}</p>
          <button
            type="button"
            onClick={() => capture.current?.stop()}
            aria-label={t("learn_stop")}
            className="inline-flex min-h-16 items-center gap-3 rounded-full bg-ink px-7 font-heading text-xl text-white shadow-card"
          >
            <StopIcon /> {t("learn_stop")}
          </button>
        </div>
      )}

      {s.phase === "checking" && (
        <div className="flex flex-col items-center gap-3" aria-live="polite">
          <Owl mood="thinking" size={90} />
          <BouncingDots />
          <p className="font-heading text-xl">{t("learn_checking")}</p>
        </div>
      )}

      {!canSpeak && (
        <>
          <p role="note" className="rounded-card bg-soft px-4 py-3 text-center">
            {t("learn_noMicNote")}
          </p>
          <Pill onClick={() => dispatch({ type: "skip" })} className="w-full" icon={<span aria-hidden="true"><Icon name="arrow" /></span>}>
            {s.index + 1 >= s.words.length ? t("learn_finish") : t("learn_next")}
          </Pill>
        </>
      )}
    </div>
    <WordList words={s.words} outcomes={s.outcomes} index={s.index} phase={s.phase} />
    </div>
  );
}

/** Desktop right column: reacting owl + today's words with status (done <Icon name="check" />, current ●, upcoming ○). */
function WordList({
  words,
  outcomes,
  index,
  phase,
}: {
  words: string[];
  outcomes: ("correct" | "missed" | null)[];
  index: number;
  phase: string;
}) {
  const { t } = useI18n();
  const mood = phase === "correct" ? "happy" : phase === "recording" ? "listening" : phase === "checking" ? "thinking" : "idle";
  return (
    <aside className="hidden flex-col gap-5 lg:col-span-5 lg:flex" aria-label={t("web_practice_list")}>
      <Card className="flex items-center justify-center bg-soft py-6">
        <Owl mood={mood} size={170} />
      </Card>
      <Card>
        <h2 className="mb-3 font-heading text-xl font-bold"><Icon name="list" /> {t("web_practice_list")}</h2>
        <ol className="flex flex-col gap-2">
          {words.map((w, i) => {
            const state = outcomes[i] ? "done" : i === index ? "now" : "next";
            return (
              <li
                key={`${w}-${i}`}
                className={cx(
                  "flex min-h-12 items-center gap-3 rounded-2xl px-3 font-heading text-xl",
                  state === "now" ? "bg-primary/15 font-bold" : "bg-soft/60",
                )}
                aria-current={state === "now" ? "step" : undefined}
              >
                <span aria-hidden="true" className={cx("w-6 text-center", state === "done" && outcomes[i] === "correct" && "text-[#15803D]")}>
                  {state === "done" ? (outcomes[i] === "correct" ? "✓" : "➜") : state === "now" ? "●" : "○"}
                </span>
                <span className="flex-1">{w}</span>
                <span className="text-sm font-normal text-muted">
                  {state === "done" ? t("web_word_done") : state === "now" ? t("web_word_now") : t("web_word_next")}
                </span>
              </li>
            );
          })}
        </ol>
      </Card>
    </aside>
  );
}
