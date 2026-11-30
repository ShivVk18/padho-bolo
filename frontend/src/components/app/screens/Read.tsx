// /read/:passageId — the child reads aloud with live highlighting (Agent 2).
// Engines in contract order: live WebSocket → upload → Web Speech (offline) → demo (lib/live/reading.ts).
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "@/lib/router";
import { ListeningOwl } from "@/components/live/ListeningOwl";
import { LivePassage } from "@/components/live/LivePassage";
import { useScreenMeta } from "@/components/app/shell/screenMeta";
import { useBackGuard } from "@/components/app/shell/useBackGuard";
import { Card, ListenButton, PageContainer } from "@/components/page";
import { MicIcon, NoVoiceNote, Pill, SoundWave, StopIcon } from "@/components/ui";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { DEMO_LISTEN_MS, demoLiveScript } from "@/data/demo";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n, type MessageKey } from "@/i18n";
import { formatElapsed } from "@/lib/live/format";
import { highlightReducer, initialHighlight } from "@/lib/live/highlight";
import { newClientId } from "@/lib/live/offline";
import { browserEnv, chooseStrategy, LiveReading, type ReadingError, type Strategy } from "@/lib/live/reading";
import { usePassage } from "@/lib/queries";
import { readingLangOf } from "@/lib/service";
import { registerSession } from "@/lib/sessions";
import { tokenise } from "@/lib/scoring";
import { speaker } from "@/lib/tts";
import type { ListenError } from "@/lib/webspeech";
import { useApp } from "@/state/context";
import { Icon } from "@/components/Icon";

type Phase = "idle" | "preparing" | "countdown" | "recording";

const LISTEN_ERROR_KEY: Record<ListenError, MessageKey> = {
  "no-speech": "noSpeech",
  "not-allowed": "micDenied",
  network: "networkErr",
  unsupported: "openInChrome",
  other: "errorGeneric",
};

const NOTE_KEY: Partial<Record<Strategy, MessageKey>> = {
  upload: "live_uploadNote",
  webspeech: "live_offlineNote",
  browser: "live_browserNote",
  demo: "live_demoNote",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Read() {
  const { passageId = "" } = useParams();
  const { t, lang } = useI18n();
  const tier = useBreakpoint();
  const { child, children, backend, mode, demo, connection, say } = useApp();
  const navigate = useNavigate();

  const passageQ = usePassage(passageId);
  const passage = passageQ.data ?? null;

  const [phase, setPhase] = useState<Phase>("idle");
  const [count, setCount] = useState<3 | 2 | 1>(3);
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [strategy, setStrategy] = useState<Strategy | null>(null);
  const [lost, setLost] = useState(false);
  const [help, setHelp] = useState<string | null>(null);
  const [hl, dispatch] = useReducer(highlightReducer, undefined, () => initialHighlight(0));

  const reading = useRef<LiveReading | null>(null);
  const sessionRef = useRef<string>("");
  const startedAt = useRef(0);
  const finishRef = useRef<() => void>(() => {});

  // Reset the highlight whenever the passage changes.
  useEffect(() => {
    if (passage) dispatch({ type: "reset", total: tokenise(passage.text).length });
  }, [passage]);

  // Leaving the screen before stopping discards everything (no attempt saved).
  useEffect(
    () => () => {
      reading.current?.cancel();
      reading.current = null;
    },
    [],
  );

  useEffect(() => {
    if (phase !== "recording") return;
    const id = setInterval(() => setElapsed(Date.now() - startedAt.current), 250);
    return () => clearInterval(id);
  }, [phase]);

  const spoken = child ? t("readSpeak", { name: child.name }) : "";
  // Focus mode: the top bar shows "पढ़ाई · 0:12" while recording (whole seconds, so it updates calmly).
  const clock = formatElapsed(Math.floor(elapsed / 1000) * 1000);
  useScreenMeta({ title: phase === "recording" ? t("web_reading_timer", { time: clock }) : t("live_title"), speak: spoken });
  useSpeakOnEnter(spoken, !!passage && phase === "idle");

  const busy = phase !== "idle";
  useBackGuard({
    when: busy,
    onConfirmLeave: () => {
      reading.current?.cancel();
      reading.current = null;
    },
  });

  const showHelp = useCallback(
    (text: string) => {
      setHelp(text);
      void say(text);
    },
    [say],
  );

  const explain = useCallback(
    (e: ReadingError) => {
      if (e.kind === "mic") return showHelp(t(e.reason === "denied" ? "micDenied" : "micUnsupported"));
      if (e.kind === "server") return showHelp((lang === "hi" ? e.message_hi : e.message_en) || t("errorGeneric"));
      if (e.kind === "listen") return showHelp(t(LISTEN_ERROR_KEY[e.error]));
      return showHelp(t("openInChrome"));
    },
    [lang, showHelp, t],
  );

  const finish = useCallback(() => {
    const r = reading.current;
    if (!r || !child || !passage) return;
    reading.current = null; // the session now lives in lib/sessions.ts, not in this screen
    const { promise, retry } = r.stop();
    registerSession({ id: sessionRef.current, childId: child.id, passageId: passage.id, promise, retry });
    navigate(`/checking/${sessionRef.current}`, { replace: true });
  }, [child, passage, navigate]);
  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  // Pre-warm the first sentence of the story so "Listen" starts immediately when tapped.
  useEffect(() => {
    if (passage?.text) speaker.prefetch(passage.text, passage.language);
  }, [passage?.text, passage?.language]);

  const start = async () => {
    if (!child || !passage || busy) return;
    speaker.cancel();
    setHelp(null);
    setLost(false);
    dispatch({ type: "reset", total: tokenise(passage.text).length });
    const chosen = chooseStrategy({ demo, mode, connection, ...browserEnv() });
    if (chosen === "unsupported") return showHelp(t("openInChrome"));
    sessionRef.current = newClientId();
    const r = new LiveReading({
      child,
      passage,
      strategy: chosen,
      backend,
      sessionId: sessionRef.current,
      clientAttemptId: newClientId(),
      demoScript: chosen === "demo" ? demoLiveScript(readingLangOf(child), DEMO_LISTEN_MS) : undefined,
      demoDurationMs: DEMO_LISTEN_MS,
    });
    r.on = {
      highlight: dispatch,
      level: setLevel,
      autoStop: () => finishRef.current(),
      strategy: (s) => {
        setStrategy(s);
        setLost(true);
      },
      notice: (e) => {
        if (e.kind === "listen" && (e.error === "not-allowed" || e.error === "network" || e.error === "unsupported")) {
          reading.current?.cancel();
          reading.current = null;
          setPhase("idle");
        }
        explain(e);
      },
    };
    reading.current = r;
    setStrategy(chosen);
    setPhase("preparing");
    try {
      await r.prepare();
    } catch (e) {
      if (reading.current === r) reading.current = null;
      r.cancel();
      setPhase("idle");
      explain(e as ReadingError);
      return;
    }
    // 3-2-1, spoken. Frames are gated off until the countdown ends.
    setPhase("countdown");
    for (const n of [3, 2, 1] as const) {
      if (reading.current !== r) return;
      setCount(n);
      void say(t(`live_count_${n}`));
      await sleep(1000);
    }
    if (reading.current !== r) return;
    speaker.cancel(); // never record our own voice
    try {
      await r.begin();
    } catch (e) {
      if (reading.current === r) reading.current = null;
      r.cancel();
      setPhase("idle");
      explain(e as ReadingError);
      return;
    }
    startedAt.current = Date.now();
    setElapsed(0);
    setPhase("recording");
  };

  if (children !== null && !child) return <Navigate to="/start" replace />;

  const recording = phase === "recording";
  const note = lost && strategy === "upload" ? "live_lostNote" : strategy ? NOTE_KEY[strategy] : undefined;
  const language = passage?.language ?? readingLangOf(child);

  const desktop = tier === "desktop";
  const status = (
    <div className="flex items-center gap-3" aria-live="polite">
      <ListeningOwl level={level} listening={recording} size={desktop ? 150 : 96} />
      <div className="flex-1">
        <p className="font-heading text-2xl font-semibold">
          {recording ? t("listening") : phase === "preparing" ? t("live_connecting") : child?.name}
        </p>
        {recording && (
          <p className="font-heading text-lg text-muted" aria-label={t("live_elapsed", { time: formatElapsed(elapsed) })}>
            <Icon name="timer" /> {formatElapsed(elapsed)}
          </p>
        )}
      </div>
    </div>
  );
  const controls = (
    <div className="flex flex-col items-center gap-3">
      {recording ? (
        <>
          <div className="w-full" role="img" aria-label={t("web_mic_level")}>
            <SoundWave level={strategy === "ws" || strategy === "upload" ? level : undefined} />
          </div>
          <p className="text-center text-muted">{t("readHint")}</p>
          <Pill tone="periwinkle" className="w-full" icon={<StopIcon />} onClick={finish} aria-label={t("readStop")}>
            {t("readStop")}
          </Pill>
        </>
      ) : (
        <>
          <Pill
            className="w-full"
            icon={<MicIcon size={30} />}
            onClick={() => void start()}
            disabled={!passage || !child || busy}
            aria-label={t("readStart")}
          >
            {busy ? t("live_getReady") : t("readStart")}
          </Pill>
          {phase === "idle" && spoken && <ListenButton text={spoken} className="w-full" />}
        </>
      )}
    </div>
  );

  return (
    <PageContainer width="reading">
      <div className="grid flex-1 gap-5 lg:grid-cols-[minmax(0,880px)_320px] lg:justify-center lg:gap-6">
        <div className="flex min-w-0 flex-col gap-4">
          {!desktop && status}
          {phase === "idle" && <NoVoiceNote text={spoken} />}
          <h1 className="sr-only">{t("live_title")}</h1>
          <article
            className="relative max-h-[55vh] overflow-y-auto rounded-card bg-card px-5 py-6 shadow-card md:px-8 md:py-8 lg:max-h-[calc(100dvh-12rem)] lg:px-10 lg:py-10"
            aria-busy={!passage}
          >
            {passage ? (
              <LivePassage
                text={passage.text}
                language={language}
                statuses={hl.statuses}
                current={hl.current}
                active={recording}
              />
            ) : passageQ.isError ? (
              <div className="flex flex-col items-start gap-3">
                <p className="font-heading text-xl">{t("live_passageMissing")}</p>
                <Pill tone="soft" onClick={() => navigate("/home", { replace: true })}>
                  {t("live_goHome")}
                </Pill>
              </div>
            ) : (
              <p className="font-heading text-xl text-muted">{t("loading")}</p>
            )}
            {phase === "countdown" && (
              <div
                className="absolute inset-0 flex items-center justify-center rounded-card bg-cream/85"
                role="status"
                aria-label={t(`live_count_${count}`)}
                data-testid="countdown"
              >
                <span className="font-heading text-[120px] font-bold leading-none text-primary lg:text-[160px]">{count}</span>
              </div>
            )}
          </article>

          {note && busy && (
            <p className="rounded-card bg-soft px-4 py-2 text-base text-ink" role="note" data-testid="live-note">
              {t(note)}
            </p>
          )}

          {help && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-card bg-[#FEF3C7] p-4">
              <p className="flex-1 font-heading text-lg">{help}</p>
              <ListenButton text={help} variant="icon" />
            </div>
          )}

          {!desktop && controls}
        </div>

        {desktop && (
          <aside className="sticky top-24 flex h-fit flex-col gap-5" aria-label={t("live_title")}>
            <Card className="flex flex-col items-center gap-4 text-center">
              {status}
            </Card>
            <Card>{controls}</Card>
          </aside>
        )}
      </div>
    </PageContainer>
  );
}
