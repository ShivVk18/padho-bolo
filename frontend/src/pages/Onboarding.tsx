// /onboarding — after the first child is added: 1) microphone check, 2) quick tour, 3) ready → first story.
// Every step speaks its message; the microphone is released as soon as the check ends or you leave.
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Owl } from "@/components/decor";
import { BrowserAICard } from "@/components/BrowserAICard";
import { useStartStory } from "@/components/learn/useStartStory";
import { Card, ListenButton, PageContainer } from "@/components/page";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { MicIcon, NoVoiceNote, Pill, SoundWave } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { cx } from "@/lib/cx";
import { speaker } from "@/lib/tts";
import { useApp } from "@/state/context";
import { Icon } from "@/components/Icon";

type MicState = "idle" | "listening" | "ok" | "denied" | "none";
const SPEECH_RMS = 0.04;
const OK_AFTER_MS = 300;

/** Mic level meter; resolves "ok" once speech is heard for a moment. */
function useMicCheck() {
  const [state, setState] = useState<MicState>("idle");
  const [level, setLevel] = useState(0);
  const stop = useRef<() => void>(() => {});

  const start = useCallback(async () => {
    speaker.cancel();
    if (!navigator.mediaDevices?.getUserMedia) {
      setState("none");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      const name = (e as { name?: string })?.name;
      setState(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "none");
      return;
    }
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    let loudSince: number | null = null;
    let raf = 0;
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((tr) => tr.stop());
      void ctx.close().catch(() => {});
    };
    stop.current = cleanup;
    setState("listening");
    const tick = () => {
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      setLevel(Math.min(1, rms * 6));
      const now = performance.now();
      if (rms >= SPEECH_RMS) {
        loudSince ??= now;
        if (now - loudSince >= OK_AFTER_MS) {
          cleanup();
          setLevel(0);
          setState("ok");
          return;
        }
      } else loudSince = null;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }, []);

  useEffect(() => () => stop.current(), []);
  return { state, level, start, stop: () => stop.current() };
}

export default function Onboarding() {
  const { t } = useI18n();
  const { say } = useApp();
  const navigate = useNavigate();
  const story = useStartStory();
  const [step, setStep] = useState(0);
  const mic = useMicCheck();
  const total = 4; // mic → in-browser AI (optional downloads) → tour → ready

  const speak =
    step === 0 ? t("onb_mic_speak") : step === 1 ? t("onb_ai_speak") : step === 2 ? t("onb_tour_speak") : t("onb_done_speak");
  useScreenMeta({ title: t("onb_title"), speak });
  useSpeakOnEnter(speak);
  useEffect(() => {
    if (step > 0) void say(speak);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (mic.state === "ok") void say(t("onb_mic_ok"));
    if (mic.state === "denied") void say(t("onb_mic_denied"));
  }, [mic.state, say, t]);

  const next = () => {
    mic.stop();
    setStep((s) => Math.min(total - 1, s + 1));
  };

  return (
    <PageContainer width="narrow" data-testid="onboarding">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold">{t("onb_title")}</h1>
        <p className="font-heading text-base text-muted" aria-live="polite">
          {t("onb_step", { n: step + 1, total })}
        </p>
      </div>
      <ol className="flex gap-2" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <li key={i} className={cx("h-2.5 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-soft")} />
        ))}
      </ol>
      <NoVoiceNote text={speak} />

      {step === 0 && (
        <Card className="flex flex-col items-center gap-5 text-center" data-testid="onb-mic">
          <Owl mood={mic.state === "ok" ? "happy" : mic.state === "listening" ? "listening" : "idle"} size={130} />
          <h2 className="font-heading text-2xl font-bold"><Icon name="mic" /> {t("onb_mic_title")}</h2>
          {mic.state === "idle" && (
            <Pill onClick={() => void mic.start()} icon={<MicIcon size={28} />}>
              {t("onb_mic_start")}
            </Pill>
          )}
          {mic.state === "listening" && (
            <>
              <p className="font-heading text-2xl" aria-live="polite">
                {t("onb_mic_say")}
              </p>
              <div className="w-full" role="img" aria-label={t("web_mic_level")}>
                <SoundWave level={mic.level} />
              </div>
            </>
          )}
          {mic.state === "ok" && (
            <p role="status" className="rounded-2xl bg-band-green px-5 py-3 font-heading text-xl" data-testid="mic-ok">
              <Icon name="check" /> {t("onb_mic_ok")}
            </p>
          )}
          {(mic.state === "denied" || mic.state === "none") && (
            <p role="alert" className="rounded-2xl bg-band-yellow px-5 py-3 font-heading text-lg">
              {mic.state === "denied" ? t("onb_mic_denied") : t("onb_mic_none")}
            </p>
          )}
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
            {mic.state === "ok" ? (
              <Pill onClick={next} icon={<span aria-hidden="true"><Icon name="arrow" /></span>}>
                {t("onb_next")}
              </Pill>
            ) : (
              <Pill tone="soft" onClick={next}>
                {t("onb_mic_skip")}
              </Pill>
            )}
            <ListenButton text={speak} />
          </div>
        </Card>
      )}

      {step === 1 && (
        <div className="flex flex-col gap-4" data-testid="onb-ai">
          <Card className="flex flex-col gap-2">
            <h2 className="font-heading text-2xl font-bold">
              <Icon name="brain" /> {t("onb_ai_title")}
            </h2>
            <p className="text-muted">{t("onb_ai_body")}</p>
          </Card>
          <BrowserAICard />
          <div className="flex flex-col gap-3 sm:flex-row">
            <Pill onClick={next} icon={<Icon name="arrow" />}>
              {t("onb_next")}
            </Pill>
            <Pill tone="soft" onClick={next}>
              {t("onb_ai_later")}
            </Pill>
            <ListenButton text={speak} />
          </div>
        </div>
      )}

      {step === 2 && (
        <Card className="flex flex-col gap-5" data-testid="onb-tour">
          <h2 className="font-heading text-2xl font-bold">{t("onb_tour_title")}</h2>
          <ol className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["📖", "onb_tour_1_t", "onb_tour_1_b"],
                ["🔊", "onb_tour_2_t", "onb_tour_2_b"],
                ["⭐", "onb_tour_3_t", "onb_tour_3_b"],
              ] as const
            ).map(([icon, title, body], i) => (
              <li key={title} className="flex flex-col gap-2 rounded-2xl bg-soft p-4">
                <span aria-hidden="true" className="text-3xl">
                  {icon}
                </span>
                <p className="font-heading text-lg font-bold">
                  {i + 1}. {t(title)}
                </p>
                <p className="text-muted">{t(body)}</p>
              </li>
            ))}
          </ol>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Pill onClick={next} icon={<span aria-hidden="true"><Icon name="arrow" /></span>}>
              {t("onb_next")}
            </Pill>
            <ListenButton text={speak} />
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card className="flex flex-col items-center gap-5 text-center" data-testid="onb-done">
          <Owl mood="happy" size={150} />
          <h2 className="font-heading text-3xl font-bold"><Icon name="party" /> {t("onb_done_title")}</h2>
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
            <Pill onClick={story.start} disabled={story.busy} icon={<span aria-hidden="true"><Icon name="book" /></span>}>
              {t("onb_first_story")}
            </Pill>
            <Pill tone="soft" onClick={() => navigate("/home", { replace: true })} icon={<span aria-hidden="true"><Icon name="home" /></span>}>
              {t("onb_home")}
            </Pill>
          </div>
        </Card>
      )}
    </PageContainer>
  );
}
