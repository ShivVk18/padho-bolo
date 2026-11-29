import { downsample, floatToPcm16, FRAME_SAMPLES, PcmFramer, pcm16Bytes, Resampler, rms } from "./pcm";
import { encodeWav } from "./wav";
import { workletUrl } from "./capture";

function sine(rate: number, seconds: number, freq = 440, amp = 0.5): Float32Array {
  const n = Math.round(rate * seconds);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / rate);
  return out;
}

/** zero crossings per second ≈ 2 × frequency */
function crossingsPerSec(x: Float32Array, rate: number): number {
  let c = 0;
  for (let i = 1; i < x.length; i++) if ((x[i - 1] < 0) !== (x[i] < 0)) c++;
  return c / (x.length / rate);
}

describe("downsampling to 16 kHz", () => {
  it.each([48000, 44100, 22050, 16000])("%i Hz → 16 kHz keeps duration and pitch", (rate) => {
    const out = downsample(sine(rate, 1), rate);
    expect(Math.abs(out.length - 16000)).toBeLessThanOrEqual(2);
    expect(crossingsPerSec(out, 16000)).toBeGreaterThan(860);
    expect(crossingsPerSec(out, 16000)).toBeLessThan(900);
    expect(rms(out)).toBeCloseTo(0.5 / Math.SQRT2, 1);
  });

  it("streaming in odd-sized chunks equals one-shot resampling", () => {
    const input = sine(44100, 0.5);
    const whole = downsample(input, 44100);
    const r = new Resampler(44100);
    const parts: number[] = [];
    for (let i = 0; i < input.length; i += 1037) parts.push(...r.process(input.subarray(i, i + 1037)));
    expect(parts.length).toBe(whole.length);
    for (let i = 0; i < whole.length; i++) expect(parts[i]).toBeCloseTo(whole[i], 6);
  });

  it("upsamples 8 kHz by interpolation", () => {
    const out = downsample(sine(8000, 1, 200), 8000);
    expect(Math.abs(out.length - 16000)).toBeLessThanOrEqual(2);
  });

  it("rejects a bad rate", () => {
    expect(() => new Resampler(0)).toThrow();
  });
});

describe("PCM16 framing", () => {
  it("clips and converts float → int16", () => {
    expect(Array.from(floatToPcm16(Float32Array.from([0, 1, -1, 2, -2, 0.5])))).toEqual([0, 32767, -32768, 32767, -32768, 16384]);
  });

  it("writes little-endian bytes", () => {
    const b = new Uint8Array(pcm16Bytes(Int16Array.from([1, -2, 0x1234])));
    expect(Array.from(b)).toEqual([1, 0, 0xfe, 0xff, 0x34, 0x12]);
  });

  it("emits 250 ms frames of 4000 samples / 8000 bytes, then flushes the rest", () => {
    const frames: ArrayBuffer[] = [];
    const f = new PcmFramer();
    f.onFrame = (x) => frames.push(x);
    // 1.1 s of 16 kHz audio in uneven pushes
    const total = 17600;
    for (let sent = 0; sent < total; sent += 1500) f.push(new Int16Array(Math.min(1500, total - sent)));
    expect(FRAME_SAMPLES).toBe(4000);
    expect(frames).toHaveLength(4);
    expect(frames.every((x) => x.byteLength === 8000)).toBe(true);
    f.flush();
    expect(frames).toHaveLength(5);
    expect(frames[4].byteLength).toBe(1600 * 2);
    expect(frames[4].byteLength % 2).toBe(0);
    f.flush();
    expect(frames).toHaveLength(5);
  });

  it("frames carry the samples in order", () => {
    const frames: ArrayBuffer[] = [];
    const f = new PcmFramer(4);
    f.onFrame = (x) => frames.push(x);
    f.push(Int16Array.from([1, 2, 3]));
    f.push(Int16Array.from([4, 5]));
    expect(Array.from(new Int16Array(frames[0]))).toEqual([1, 2, 3, 4]);
  });
});

describe("WAV encoder (upload fallback)", () => {
  it("writes a 16 kHz mono PCM16 RIFF header", async () => {
    const blob = encodeWav([new ArrayBuffer(8000), new ArrayBuffer(8000)]);
    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(44 + 16000);
    const v = new DataView(await blob.slice(0, 44).arrayBuffer());
    const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
    expect(tag(0)).toBe("RIFF");
    expect(tag(8)).toBe("WAVE");
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(16000);
  });
});

it("worklet URL follows the app base", () => {
  expect(workletUrl("/")).toBe("/worklets/pcm-capture.js");
  expect(workletUrl("/padho-bolo/")).toBe("/padho-bolo/worklets/pcm-capture.js");
  expect(workletUrl("/x")).toBe("/x/worklets/pcm-capture.js");
});
