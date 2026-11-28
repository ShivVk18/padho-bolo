import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Owl } from "@/components/decor";
import { Layout } from "@/components/Layout";
import { MicIcon, NoVoiceNote, Pill, SoundWave, SpeakerButton, StopIcon } from "@/components/ui";
import { DEMO_LISTEN_MS } from "@/data/demo";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n, type MessageKey } from "@/i18n";
import { isRecordingSupported, Recorder } from "@/lib/recorder";
import { speaker } from "@/lib/tts";
import { readingLangOf } from "@/lib/service";
import { BrowserListener, isWebSpeechSupported, type ListenError } from "@/lib/webspeech";
import { useApp } from "@/state/context";

type Phase = "idle" | "starting" | "listening" | "stopping";

const ERROR_KEY: Record<ListenError, MessageKey> = {
  "no-speech": "noSpeech",
  "not-allowed": "micDenied",
  network: "networkErr",
  unsupported: "openInChrome",
  other: "errorGeneric",
};

export default function Read() {
  const { t } = useI18n();
  const { child, passage, loadPassage, mode, startAssess, say } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const keepPassage = (location.state as { keep?: boolean } | null)?.keep === true;

  const [phase, setPhase] = useState<Phase>("idle");
  const [level, setLevel] = useState(0);
  const [help, setHelp] = useState<MessageKey | null>(null);
  const [loadError, setLoadError] = useState(false);
  // Retrying the same story is only valid if it is still in the child's reading language.
  const [ready, setReady] = useState(keepPassage && !!passage && passage.language === readingLangOf(child));

  const recorder = useRef<Recorder | null>(null);
  const listener = useRef<BrowserListener | null>(null);
  const demoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Fresh passage each visit (unless retrying the same story).
  useEffect(() => {
    if (ready) return;
    let alive = true;
    loadPassage()
      .then((p) => alive && (p ? setReady(true) : setLoadError(true)))
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, [ready, loadPassage]);

  // Release mic / recognition when leaving the screen.
  useEffect(
    () => () => {
      recorder.current?.cancel();
      listener.current?.abort();
      clearTimeout(demoTimer.current);
    },
    [],
  );

  const spoken = child ? t("readSpeak", { name: child.name }) : "";
  useSpeakOnEnter(spoken, ready);

  const showHelp = useCallback(
    (key: MessageKey) => {
      setHelp(key);
      void say(t(key));
    },
    [say, t],
  );

  const goCheck = useCallback(
    (input: Parameters<typeof startAssess>[0]) => {
      startAssess(input);
      navigate("/checking", { replace: true });
    },
    [startAssess, navigate],
  );

  const finishRecording = useCallback(async () => {
    const r = recorder.current;
    if (!r) return;
    setPhase("stopping");
    try {
      const res = await r.stop();
      recorder.current = null;
      goCheck({ audio: res.blob });
    } catch {
      setPhase("idle");
      showHelp("errorGeneric");
    }
  }, [goCheck, showHelp]);

  const finishListening = useCallback(async () => {
    const l = listener.current;
    if (!l) return;
    setPhase("stopping");
    const res = await l.stop();
    listener.current = null;
    goCheck({ listen: res });
  }, [goCheck]);

  const start = async () => {
    speaker.cancel(); // never record our own voice
    setHelp(null);
    if (mode === "demo") {
      setPhase("listening");
      demoTimer.current = setTimeout(() => goCheck({}), DEMO_LISTEN_MS);
      return;
    }
    if (mode === "server") {
      if (!isRecordingSupported()) return showHelp("micUnsupported");
      const r = new Recorder();
      r.onLevel = setLevel;
      r.onAutoStop = () => void finishRecording();
      recorder.current = r;
      setPhase("starting");
      try {
        await r.start();
        setPhase("listening");
      } catch (e) {
        recorder.current = null;
        setPhase("idle");
        const name = (e as { name?: string })?.name;
        showHelp(name === "NotAllowedError" || name === "SecurityError" ? "micDenied" : "micUnsupported");
      }
      return;
    }
    // browser fallback
    if (!isWebSpeechSupported()) return showHelp("openInChrome");
    const l = new BrowserListener();
    l.onError = (err) => {
      if (err === "not-allowed" || err === "network" || err === "unsupported") {
        listener.current = null;
        l.abort();
        setPhase("idle");
      }
      showHelp(ERROR_KEY[err]);
    };
    l.onAutoStop = () => void finishListening();
    l.onActivity = (a) => setLevel(a ? 0.7 : 0.1);
    listener.current = l;
    try {
      l.start(passage?.language === "en" ? "en-IN" : "hi-IN");
      setPhase("listening");
    } catch {
      listener.current = null;
      showHelp("openInChrome");
    }
  };

  const stop = () => {
    if (mode === "demo") {
      clearTimeout(demoTimer.current);
      goCheck({});
    } else if (recorder.current) void finishRecording();
    else if (listener.current) void finishListening();
  };

  const listening = phase === "listening" || phase === "stopping";

  return (
    <Layout>
      <div className="flex flex-1 flex-col gap-5">
        <div className="flex items-center gap-3">
          <Owl mood={listening ? "listening" : "idle"} size={84} />
          <p className="flex-1 font-heading text-2xl font-semibold" aria-live="polite">
            {listening ? t("listening") : child?.name}
          </p>
          {!listening && spoken && <SpeakerButton text={spoken} />}
        </div>
        {!listening && <NoVoiceNote text={spoken} />}

        <article className="rounded-card bg-card px-5 py-6 shadow-card" aria-busy={!ready}>
          {ready && passage ? (
            passage.language === "en" ? (
              <p className="font-heading text-[30px] font-medium leading-[1.7] tracking-[0.01em] text-ink" lang="en">
                {passage.text}
              </p>
            ) : (
              <p className="font-reading text-[30px] leading-[1.9] text-ink" lang="hi">
                {passage.text}
              </p>
            )
          ) : loadError ? (
            <p className="font-heading text-xl">{t("errorGeneric")}</p>
          ) : (
            <p className="font-heading text-xl text-muted">{t("loading")}</p>
          )}
        </article>

        {help && (
          <div role="alert" className="flex items-center gap-3 rounded-card bg-[#FEF3C7] p-4">
            <p className="flex-1 font-heading text-lg">{t(help)}</p>
            <SpeakerButton text={t(help)} />
          </div>
        )}

        <div className="mt-auto flex flex-col items-center gap-3">
          {listening ? (
            <>
              <SoundWave level={mode === "server" ? level : undefined} />
              <p className="text-muted">{t("readHint")}</p>
              <Pill tone="periwinkle" className="w-full" icon={<StopIcon />} onClick={stop} disabled={phase === "stopping"}>
                {t("readStop")}
              </Pill>
            </>
          ) : (
            <Pill
              className="w-full"
              icon={<MicIcon size={30} />}
              onClick={() => void start()}
              disabled={!ready || phase === "starting"}
            >
              {t("readStart")}
            </Pill>
          )}
        </div>
      </div>
    </Layout>
  );
}
