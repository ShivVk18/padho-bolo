// Microphone recorder: MediaRecorder + a Web Audio analyser for the live level
// and silence detection. Always releases the mic tracks when done.

export const SILENCE_STOP_MS = 4000;
export const MAX_RECORD_MS = 90000;
/** RMS (0..1 of full scale) above which we treat the frame as speech. */
export const SPEECH_RMS = 0.03;

const PREFERRED_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

export function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return PREFERRED_TYPES.find((t) => {
    try {
      return MediaRecorder.isTypeSupported(t);
    } catch {
      return false;
    }
  });
}

export function isRecordingSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined"
  );
}

export type StopReason = "user" | "silence" | "max";

/**
 * Pure silence detector (exported for tests): feed it RMS samples with timestamps;
 * returns a stop reason once speech has started and then stayed quiet long enough,
 * or the hard limit is reached.
 */
export class SilenceDetector {
  private startedAt: number | null = null;
  private lastLoudAt: number | null = null;
  speechStarted = false;

  private silenceMs: number;
  private maxMs: number;
  private threshold: number;

  constructor(silenceMs = SILENCE_STOP_MS, maxMs = MAX_RECORD_MS, threshold = SPEECH_RMS) {
    this.silenceMs = silenceMs;
    this.maxMs = maxMs;
    this.threshold = threshold;
  }

  push(rms: number, now: number): StopReason | null {
    if (this.startedAt === null) this.startedAt = now;
    if (rms >= this.threshold) {
      this.speechStarted = true;
      this.lastLoudAt = now;
    }
    if (now - this.startedAt >= this.maxMs) return "max";
    if (this.speechStarted && this.lastLoudAt !== null && now - this.lastLoudAt >= this.silenceMs) return "silence";
    return null;
  }
}

export interface RecordingResult {
  blob: Blob;
  durationMs: number;
  reason: StopReason;
  speechDetected: boolean;
}

export class Recorder {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private ctx: AudioContext | null = null;
  private chunks: BlobPart[] = [];
  private timer: ReturnType<typeof setInterval> | undefined;
  private startedAt = 0;
  private reason: StopReason = "user";
  private detector = new SilenceDetector();
  private done: Promise<RecordingResult> | null = null;
  private resolveDone: ((r: RecordingResult) => void) | null = null;
  private rejectDone: ((e: unknown) => void) | null = null;

  /** live input level 0..1 for the sound-wave animation */
  level = 0;
  onLevel: ((level: number) => void) | null = null;
  /** called when recording stops on its own (silence / max length) */
  onAutoStop: ((r: StopReason) => void) | null = null;

  get recording(): boolean {
    return this.recorder?.state === "recording";
  }

  /** Asks for the mic and starts recording. Rejects with the getUserMedia error (e.g. NotAllowedError). */
  async start(): Promise<void> {
    if (!isRecordingSupported()) throw new Error("unsupported");
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
    });
    try {
      const mimeType = pickMimeType();
      this.recorder = mimeType ? new MediaRecorder(this.stream, { mimeType }) : new MediaRecorder(this.stream);
    } catch (e) {
      this.release();
      throw e;
    }
    this.chunks = [];
    this.detector = new SilenceDetector();
    this.done = new Promise<RecordingResult>((res, rej) => {
      this.resolveDone = res;
      this.rejectDone = rej;
    });
    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };
    this.recorder.onstop = () => {
      const type = this.recorder?.mimeType || "audio/webm";
      const blob = new Blob(this.chunks, { type });
      const r: RecordingResult = {
        blob,
        durationMs: performance.now() - this.startedAt,
        reason: this.reason,
        speechDetected: this.detector.speechStarted,
      };
      this.release();
      this.resolveDone?.(r);
    };
    this.recorder.onerror = (e) => {
      this.release();
      this.rejectDone?.(e);
    };

    this.setupAnalyser();
    this.startedAt = performance.now();
    this.recorder.start(1000);
  }

  private setupAnalyser() {
    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC || !this.stream) return;
    try {
      this.ctx = new AC();
      const src = this.ctx.createMediaStreamSource(this.stream);
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      this.timer = setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        this.level = Math.min(1, rms * 8);
        this.onLevel?.(this.level);
        const stop = this.detector.push(rms, performance.now());
        if (stop && this.recording) {
          this.reason = stop;
          this.recorder?.stop();
          this.onAutoStop?.(stop);
        }
      }, 100);
    } catch {
      // Analyser is best-effort; keep a hard time limit anyway.
      this.timer = setInterval(() => {
        if (performance.now() - this.startedAt >= MAX_RECORD_MS && this.recording) {
          this.reason = "max";
          this.recorder?.stop();
          this.onAutoStop?.("max");
        }
      }, 500);
    }
  }

  /** Stops recording and resolves with the audio. */
  stop(): Promise<RecordingResult> {
    if (!this.done) return Promise.reject(new Error("not_started"));
    if (this.recording) {
      this.reason = "user";
      this.recorder?.stop();
    }
    return this.done;
  }

  /** Resolves when recording ends for any reason. */
  finished(): Promise<RecordingResult> {
    return this.done ?? Promise.reject(new Error("not_started"));
  }

  /** Abort without producing audio (e.g. leaving the screen). */
  cancel(): void {
    if (this.recorder && this.recorder.state !== "inactive") {
      this.recorder.onstop = null;
      try {
        this.recorder.stop();
      } catch {
        /* ignore */
      }
    }
    this.release();
  }

  private release() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.ctx && this.ctx.state !== "closed") void this.ctx.close().catch(() => {});
    this.ctx = null;
    this.level = 0;
    this.onLevel?.(0);
  }
}
