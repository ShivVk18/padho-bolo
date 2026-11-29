import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { Grade, ReadingLanguage } from "@contracts/types";
import { Avatar } from "@/components/avatars/Avatar";
import { AVATAR_IDS } from "@/components/avatars/ids";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { ReadingLangCards } from "@/components/ReadingLang";
import { NoVoiceNote, Pill } from "@/components/ui";
import { ListenButton } from "@/components/page";
import { Owl } from "@/components/decor";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";

function Pencils({ n }: { n: number }) {
  return (
    <div className="flex items-end justify-center gap-1" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <svg key={i} viewBox="0 0 20 64" width="20" height="60" style={{ transform: `rotate(${(i - (n - 1) / 2) * 10}deg)` }}>
          <rect x="4" y="2" width="12" height="8" rx="2" fill="#F4A7C0" />
          <rect x="4" y="10" width="12" height="3" fill="#9CA3AF" />
          <rect x="4" y="13" width="12" height="36" fill="#FAD565" />
          <rect x="8.5" y="13" width="3" height="36" fill="#F59E0B" opacity="0.6" />
          <path d="M4 49 L16 49 L10 62 Z" fill="#F7D9B5" />
          <path d="M8 57.5 L12 57.5 L10 62 Z" fill="#1E1B2E" />
        </svg>
      ))}
    </div>
  );
}

// One question per screen: name → class → reading language → avatar.
const STEP_SPEECH = ["setupNameSpeak", "setupGradeSpeak", "setupLangSpeak", "setupAvatarSpeak"] as const;
const STEP_Q = ["setupNameQ", "setupGradeQ", "setupLangQ", "setupAvatarQ"] as const;

export default function Setup() {
  const { t } = useI18n();
  const { addChild, children } = useApp();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState<Grade | null>(null);
  const [readingLang, setReadingLang] = useState<ReadingLanguage | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const spoken = t(STEP_SPEECH[step]);
  useSpeakOnEnter(spoken);
  useScreenMeta({ title: t("nav_title_setup"), speak: spoken });

  const finish = async (avatar: string) => {
    if (!grade || saving) return;
    setSaving(true);
    setError(false);
    try {
      const first = (children?.length ?? 0) === 0;
      await addChild({ name: name.trim(), grade, avatar, reading_language: readingLang ?? "hi" });
      // v4: the very first child → onboarding (mic check + quick tour); later children go straight home.
      navigate(first ? "/onboarding" : "/home", { replace: true });
    } catch {
      setError(true);
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-5" data-testid="setup">
        <div className="flex items-center gap-2" aria-hidden="true">
          {STEP_Q.map((_, i) => (
            <span key={i} className={`h-3 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-soft"}`} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Owl mood="idle" size={88} />
          <h1 className="flex-1 font-heading text-3xl font-bold leading-tight">{t(STEP_Q[step])}</h1>
          <ListenButton text={spoken} />
        </div>
        <NoVoiceNote text={spoken} />

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={reduce ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? undefined : { opacity: 0, x: -24 }}
            transition={{ duration: 0.3 }}
            className="flex flex-1 flex-col gap-5"
          >
            {step === 0 && (
              <form
                className="flex flex-1 flex-col gap-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (name.trim()) setStep(1);
                }}
              >
                <input
                  autoFocus
                  value={name}
                  maxLength={40}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("setupNamePlaceholder")}
                  aria-label={t("setupNameQ")}
                  className="min-h-20 w-full rounded-card border-4 border-soft bg-card px-5 font-heading text-3xl shadow-card outline-none focus:border-periwinkle"
                />
                <Pill type="submit" disabled={!name.trim()} className="mt-2 w-full">
                  {t("next")} <span aria-hidden="true">→</span>
                </Pill>
              </form>
            )}

            {step === 1 && (
              <div className="grid grid-cols-1 gap-4">
                {([1, 2, 3] as Grade[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setGrade(g);
                      setStep(2);
                    }}
                    aria-pressed={grade === g}
                    className={`flex min-h-24 items-center gap-5 rounded-card bg-card px-6 py-3 text-left shadow-card transition active:scale-[0.98] ${
                      grade === g ? "ring-4 ring-primary" : ""
                    }`}
                  >
                    <span className="w-20">
                      <Pencils n={g} />
                    </span>
                    <span className="font-heading text-3xl font-bold">{t("gradeLabel", { n: g })}</span>
                  </button>
                ))}
              </div>
            )}

            {step === 2 && (
              <ReadingLangCards
                value={readingLang}
                onChoose={(l) => {
                  setReadingLang(l);
                  setStep(3);
                }}
              />
            )}

            {step === 3 && (
              <div className="grid grid-cols-3 gap-3">
                {AVATAR_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    disabled={saving}
                    onClick={() => void finish(id)}
                    className="flex min-h-16 flex-col items-center gap-1 rounded-card bg-card p-3 shadow-card transition active:scale-95"
                  >
                    <Avatar id={id} size={72} />
                    <span className="font-heading text-lg">{t(`avatar_${id}`)}</span>
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {error && (
          <p role="alert" className="rounded-card bg-[#FDE2E2] p-4 font-heading text-lg">
            {t("errorGeneric")}
          </p>
        )}

        {step > 0 && (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            className="min-h-16 self-start rounded-full px-5 font-heading text-lg text-muted hover:bg-card"
          >
            <span aria-hidden="true">←</span> {t("back")}
          </button>
        )}
    </div>
  );
}
