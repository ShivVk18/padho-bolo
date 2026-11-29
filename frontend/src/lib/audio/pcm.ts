// Pure PCM helpers for live streaming (contracts/ws-protocol.md): mic float32 at the
// AudioContext rate → 16 kHz mono PCM16 little-endian, cut into 250 ms frames.

export const TARGET_RATE = 16000;
/** 250 ms at 16 kHz = 4000 samples = 8000 bytes (recommended frame size). */
export const FRAME_SAMPLES = 4000;

/**
 * Resamples mono float32 audio from `inRate` to `outRate` (default 16 kHz).
 * Downsampling averages every input sample that falls into an output sample's
 * interval (a box low-pass filter, enough for speech recognition); upsampling
 * interpolates linearly. Stateless: feed it whole chunks via `Resampler` to keep
 * the fractional position across chunks.
 */
export function downsample(input: Float32Array, inRate: number, outRate = TARGET_RATE): Float32Array {
  return new Resampler(inRate, outRate).process(input);
}

/**
 * Streaming resampler. Output sample k covers input [k·ratio, (k+1)·ratio) in ABSOLUTE input
 * positions, so the result does not depend on how the input is chunked.
 */
export class Resampler {
  private readonly ratio: number;
  /** outputs produced so far */
  private produced = 0;
  /** absolute input index of carry[0] */
  private offset = 0;
  private carry: Float32Array = new Float32Array(0);
  private readonly inRate: number;
  private readonly outRate: number;

  constructor(inRate: number, outRate = TARGET_RATE) {
    if (!(inRate > 0) || !(outRate > 0)) throw new Error("bad_sample_rate");
    this.inRate = inRate;
    this.outRate = outRate;
    this.ratio = inRate / outRate;
  }

  process(chunk: Float32Array): Float32Array {
    if (this.inRate === this.outRate) return chunk.slice();
    const data = new Float32Array(this.carry.length + chunk.length);
    data.set(this.carry, 0);
    data.set(chunk, this.carry.length);
    const end = this.offset + data.length; // absolute end (exclusive)
    const out: number[] = [];
    let k = this.produced;
    if (this.ratio >= 1) {
      // average the input samples in [k·ratio, (k+1)·ratio)
      while (Math.floor((k + 1) * this.ratio) <= end) {
        const a = Math.floor(k * this.ratio);
        const b = Math.max(a + 1, Math.floor((k + 1) * this.ratio));
        let sum = 0;
        for (let i = a; i < b; i++) sum += data[i - this.offset];
        out.push(sum / (b - a));
        k++;
      }
    } else {
      while (Math.floor(k * this.ratio) + 1 < end) {
        const pos = k * this.ratio;
        const a = Math.floor(pos);
        const f = pos - a;
        out.push(data[a - this.offset] * (1 - f) + data[a + 1 - this.offset] * f);
        k++;
      }
    }
    this.produced = k;
    const keepFrom = Math.min(end, Math.floor(k * this.ratio));
    this.carry = data.slice(keepFrom - this.offset);
    this.offset = keepFrom;
    return Float32Array.from(out);
  }
}

/** float32 [-1, 1] → int16 (clipped). */
export function floatToPcm16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

/** Little-endian bytes of int16 samples (what the server expects, regardless of platform). */
export function pcm16Bytes(samples: Int16Array): ArrayBuffer {
  const buf = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < samples.length; i++) view.setInt16(i * 2, samples[i], true);
  return buf;
}

/** Root-mean-square level of float samples (0..1 of full scale). */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/** Collects 16 kHz int16 samples and emits fixed-size frames (default 4000 samples = 8000 bytes). */
export class PcmFramer {
  private buf: Int16Array;
  private fill = 0;
  private readonly size: number;
  onFrame: ((frame: ArrayBuffer) => void) | null = null;

  constructor(size = FRAME_SAMPLES) {
    this.size = size;
    this.buf = new Int16Array(size);
  }

  push(samples: Int16Array): void {
    let i = 0;
    while (i < samples.length) {
      const n = Math.min(this.size - this.fill, samples.length - i);
      this.buf.set(samples.subarray(i, i + n), this.fill);
      this.fill += n;
      i += n;
      if (this.fill === this.size) {
        this.onFrame?.(pcm16Bytes(this.buf));
        this.fill = 0;
      }
    }
  }

  /** Emits any remaining samples as a final (shorter, still even-length) frame. */
  flush(): void {
    if (this.fill > 0) this.onFrame?.(pcm16Bytes(this.buf.subarray(0, this.fill)));
    this.fill = 0;
  }
}
