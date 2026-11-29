// Microphone → 16 kHz PCM16 frames via an AudioWorklet (public/worklets/pcm-capture.js).
// Falls back to a ScriptProcessorNode where AudioWorklet is missing. Always releases the mic.
import { floatToPcm16, PcmFramer, Resampler, rms, TARGET_RATE } from "./pcm";

export const MIC_CONSTRAINTS: MediaStreamConstraints = {
  audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
};

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | undefined {
  if (typeof window === "undefined") return undefined;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
}

/** PCM streaming needs getUserMedia + Web Audio. */
export function isPcmCaptureSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && !!audioContextCtor();
}

export function workletUrl(base: string = import.meta.env.BASE_URL ?? "/"): string {
  return `${base.endsWith("/") ? base : base + "/"}worklets/pcm-capture.js`;
}

export class MicCapture {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private node: AudioNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private resampler: Resampler | null = null;
  private framer = new PcmFramer();
  /** false while e.g. the countdown is spoken: samples are dropped, never sent. */
  gate = false;

  /** 250 ms PCM16 frame (8000 bytes) */
  onFrame: ((frame: ArrayBuffer) => void) | null = null;
  /** mic level 0..1 (for the owl / sound wave), roughly every 40–130 ms */
  onLevel: ((level: number, rms: number) => void) | null = null;

  constructor() {
    this.framer.onFrame = (f) => this.onFrame?.(f);
  }

  get active(): boolean {
    return this.stream !== null;
  }

  /** Asks for the mic. Rejects with the getUserMedia error (e.g. NotAllowedError). */
  async start(): Promise<void> {
    const AC = audioContextCtor();
    if (!AC || !navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
    this.stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
    try {
      this.ctx = new AC();
      if (this.ctx.state === "suspended") await this.ctx.resume().catch(() => {});
      this.resampler = new Resampler(this.ctx.sampleRate, TARGET_RATE);
      this.source = this.ctx.createMediaStreamSource(this.stream);
      if (this.ctx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
        await this.ctx.audioWorklet.addModule(workletUrl());
        const node = new AudioWorkletNode(this.ctx, "pcm-capture", { numberOfInputs: 1, numberOfOutputs: 0 });
        node.port.onmessage = (e: MessageEvent<Float32Array>) => this.handle(e.data);
        this.source.connect(node);
        this.node = node;
      } else {
        // Legacy fallback (old Safari / WebView). Deprecated but widely available.
        const sp = this.ctx.createScriptProcessor(4096, 1, 1);
        sp.onaudioprocess = (e) => this.handle(new Float32Array(e.inputBuffer.getChannelData(0)));
        this.source.connect(sp);
        sp.connect(this.ctx.destination); // required for onaudioprocess to fire; outputs silence
        this.node = sp;
      }
    } catch (e) {
      this.release();
      throw e;
    }
  }

  private handle(samples: Float32Array) {
    const level = rms(samples);
    this.onLevel?.(Math.min(1, level * 8), level);
    if (!this.gate || !this.resampler) return;
    this.framer.push(floatToPcm16(this.resampler.process(samples)));
  }

  /** Stops the mic; the last partial frame is emitted first. */
  stop(): void {
    if (this.gate) this.framer.flush();
    this.gate = false;
    this.release();
  }

  private release() {
    try {
      this.source?.disconnect();
      this.node?.disconnect();
    } catch {
      /* ignore */
    }
    if (this.node && "port" in this.node) (this.node as AudioWorkletNode).port.onmessage = null;
    this.node = null;
    this.source = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.ctx && this.ctx.state !== "closed") void this.ctx.close().catch(() => {});
    this.ctx = null;
    this.onLevel?.(0, 0);
  }
}
