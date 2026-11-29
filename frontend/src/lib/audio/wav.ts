// Minimal WAV (RIFF PCM16 mono) encoder for the upload fallback: the frames we already
// captured for the WebSocket become a file POST /api/assess accepts. In memory only.

export function encodeWav(frames: ArrayBuffer[], sampleRate = 16000): Blob {
  const dataLen = frames.reduce((n, f) => n + f.byteLength, 0);
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, "RIFF");
  v.setUint32(4, 36 + dataLen, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true); // PCM chunk size
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); // byte rate
  v.setUint16(32, 2, true); // block align
  v.setUint16(34, 16, true); // bits per sample
  str(36, "data");
  v.setUint32(40, dataLen, true);
  return new Blob([header, ...frames], { type: "audio/wav" });
}
