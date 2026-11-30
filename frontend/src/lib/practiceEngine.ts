// How a practice word is heard and checked (Agent 3).
//
//   server  – short MediaRecorder clip (stops after ~1.5 s of silence, a tap, or 5 s) → POST /api/practice.
//             The server decides (deterministic compare) and updates mastery.
//   browser – offline / Whisper still loading: Web Speech single-word recognition + the same client-side
//             compare (lib/practice.isMatch). NOT counted: no mastery update (the parent is told so).
//   demo    – scripted success after a short pause (no mic).
//   none    – no mic API at all: the screen shows a friendly note and lets the family listen + move on.
import { recordPractice } from "./mastery";
import type { PracticeResult, ReadingLanguage } from "@contracts/types";
import { api } from "./api";
import { transcriptMatches } from "./practice";
import { isRecordingSupported, Recorder, SilenceDetector } from "./recorder";
import { speaker } from "./tts";
import { BrowserListener, isWebSpeechSupported } from "./webspeech";

export const WORD_SILENCE_MS = 1500;
export const WORD_MAX_MS = 5000;

export interface WordAttempt {
  correct: boolean;
  heard: string;
  /** server only */
  result?: PracticeResult;
}

export interface WordCapture {
  /** Tap to stop listening early. */
  stop(): void;
  /** Abort without checking (leaving the screen). */
  cancel(): void;
  /** Resolves when listening has ended (the UI then shows "checking"). */
  recorded: Promise<void>;
  /** Resolves with the verdict; rejects with Error("mic_denied" | "check_failed"). */
  done: Promise<WordAttempt>;
}

export type CheckerKind = "server" | "browser" | "demo" | "none";

export interface PracticeChecker {
  kind: CheckerKind;
  /** true when results update mastery on the server */
  counted: boolean;
  start(word: string, onLevel?: (level: number) => void): WordCapture;
}

function micError(e: unknown): Error {
  const name = (e as { name?: string } | null)?.name ?? "";
  return new Error(name === "NotAllowedError" || name === "SecurityError" ? "mic_denied" : "check_failed");
}

// ---- server -----------------------------------------------------------------------------------

/** Records one short word. Stops on ~1.5 s of silence after speech, a tap, or 5 s. */
export function recordWordClip(onLevel?: (level: number) => void): {
  stop: () => void;
  cancel: () => void;
  blob: Promise<Blob>;
} {
  const rec = new Recorder();
  const detector = new SilenceDetector(WORD_SILENCE_MS, WORD_MAX_MS);
  let cancelled = false;
  let hardStop: ReturnType<typeof setTimeout> | undefined;
  const stopNow = () => {
    clearTimeout(hardStop);
    if (rec.recording) void rec.stop().catch(() => {});
  };
  const blob = (async () => {
    try {
      await rec.start();
    } catch (e) {
      throw micError(e);
    }
    if (cancelled) {
      rec.cancel();
      throw new Error("cancelled");
    }
    rec.onLevel = (level) => {
      onLevel?.(level);
      // Recorder reports min(1, rms * 8); feed the word-length silence detector the same RMS.
      if (detector.push(level / 8, performance.now())) stopNow();
    };
    hardStop = setTimeout(stopNow, WORD_MAX_MS);
    const r = await rec.finished();
    clearTimeout(hardStop);
    return r.blob;
  })();
  return {
    stop: stopNow,
    cancel: () => {
      cancelled = true;
      clearTimeout(hardStop);
      rec.cancel();
    },
    blob,
  };
}

export function serverChecker(childId: number, language: ReadingLanguage): PracticeChecker {
  return {
    kind: "server",
    counted: true,
    start(word, onLevel) {
      const clip = recordWordClip(onLevel);
      const recorded = clip.blob.then(() => undefined);
      const done = clip.blob.then(async (blob) => {
        try {
          const result = await api.practice(blob, childId, word, language);
          return { correct: result.correct, heard: result.heard, result };
        } catch {
          throw new Error("check_failed");
        }
      });
      return { stop: clip.stop, cancel: clip.cancel, recorded, done };
    },
  };
}

// ---- browser (Web Speech) -------------------------------------------------------------------

export function browserChecker(language: ReadingLanguage, childId?: number): PracticeChecker {
  return {
    kind: "browser",
    // Counted on this device (lib/mastery.ts) when we know the child.
    counted: childId !== undefined,
    start(word) {
      const listener = new BrowserListener();
      let quiet: ReturnType<typeof setTimeout> | undefined;
      let hard: ReturnType<typeof setTimeout> | undefined;
      let failed: Error | null = null;
      let resolveHeard: (transcript: string) => void = () => {};
      const heardP = new Promise<string>((res) => (resolveHeard = res));
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(quiet);
        clearTimeout(hard);
        void listener.stop().then((r) => resolveHeard(r.transcript));
      };
      listener.onInterim = (text) => {
        clearTimeout(quiet);
        // Stop as soon as the word is heard; otherwise ~1.5 s after the last sound.
        if (transcriptMatches(word, text)) finish();
        else quiet = setTimeout(finish, WORD_SILENCE_MS);
      };
      listener.onError = (e) => {
        if (e === "no-speech") return;
        failed = new Error(e === "not-allowed" ? "mic_denied" : "check_failed");
        finish();
      };
      try {
        listener.start(language === "en" ? "en-IN" : "hi-IN");
        hard = setTimeout(finish, WORD_MAX_MS);
      } catch {
        failed = new Error("check_failed");
        finished = true;
        resolveHeard("");
      }
      const recorded = heardP.then(() => undefined);
      const done = heardP.then((transcript) => {
        const heard = transcript.trim();
        if (failed && !heard) throw failed;
        const correct = transcriptMatches(word, heard);
        if (childId !== undefined) recordPractice(childId, language, word, correct);
        return { correct, heard };
      });
      return {
        stop: finish,
        cancel: () => {
          finished = true;
          clearTimeout(quiet);
          clearTimeout(hard);
          listener.abort();
        },
        recorded,
        done,
      };
    },
  };
}

// ---- demo + none ----------------------------------------------------------------------------

export function demoChecker(delayMs = 1200): PracticeChecker {
  return {
    kind: "demo",
    counted: false,
    start(word) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let finishNow: () => void = () => {};
      const recorded = new Promise<void>((res) => {
        finishNow = () => {
          clearTimeout(timer);
          res();
        };
        timer = setTimeout(res, delayMs);
      });
      const done = recorded.then(() => ({ correct: true, heard: word }));
      return { stop: () => finishNow(), cancel: () => clearTimeout(timer), recorded, done };
    },
  };
}

export const noChecker: PracticeChecker = {
  kind: "none",
  counted: false,
  start() {
    const done = Promise.reject(new Error("check_failed"));
    done.catch(() => {});
    return { stop: () => {}, cancel: () => {}, recorded: Promise.resolve(), done };
  },
};

export interface CheckerInput {
  demo: boolean;
  /** app mode: "server" means Whisper is ready on the backend */
  mode: string;
  childId: number;
  language: ReadingLanguage;
}

export function chooseChecker({ demo, mode, childId, language }: CheckerInput): PracticeChecker {
  if (demo || mode === "demo") return demoChecker();
  if (mode === "server" && isRecordingSupported()) return serverChecker(childId, language);
  if (isWebSpeechSupported()) return browserChecker(language, childId);
  return noChecker;
}

// ---- speech -----------------------------------------------------------------------------------

export const WORD_RATE = 0.8;

/**
 * Says "सुनो:" in the app language, then the word in the reading language, both slowed to 0.8.
 * Restores the user's speech rate afterwards. Resolves when speaking ends (or is cancelled).
 */
export async function speakWord(prefix: string, word: string, appLang: "hi" | "en", readingLang: ReadingLanguage): Promise<void> {
  const prev = speaker.rate;
  speaker.rate = Math.min(prev, WORD_RATE);
  try {
    void speaker.speak(prefix, appLang);
    await speaker.enqueue(word, readingLang);
  } finally {
    speaker.rate = prev;
  }
}
