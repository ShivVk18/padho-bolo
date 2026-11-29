// AudioWorklet (Agent 2): forwards mono mic samples to the main thread in ~2048-sample
// batches. Resampling to 16 kHz + PCM16 framing happen on the main thread (src/lib/audio/pcm.ts)
// so that logic stays pure and unit-testable.
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.batch = new Float32Array(2048);
    this.fill = 0;
    this.port.onmessage = (e) => {
      if (e.data === "flush" && this.fill > 0) {
        this.port.postMessage(this.batch.slice(0, this.fill));
        this.fill = 0;
      }
    };
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const ch0 = input[0];
    const n = ch0.length;
    for (let i = 0; i < n; i++) {
      // Downmix if the browser hands us stereo.
      let s = ch0[i];
      if (input.length > 1) {
        for (let c = 1; c < input.length; c++) s += input[c][i];
        s /= input.length;
      }
      this.batch[this.fill++] = s;
      if (this.fill === this.batch.length) {
        this.port.postMessage(this.batch.slice(0));
        this.fill = 0;
      }
    }
    return true;
  }
}

registerProcessor("pcm-capture", PcmCaptureProcessor);
