// GET /api/tts?lang=hi|en&text=…&speed=1 → audio/wav from the TTS service (backend/: Piper, an Indian
// female Hindi voice + an English voice). TTS_API_URL points at it (Docker: http://tts:8000).
// Any failure answers 503 and the app falls back to the browser's own voice.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const base = () => (process.env.TTS_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("warm")) {
    try {
      const res = await fetch(`${base()}/health`, { signal: AbortSignal.timeout(3000) });
      return Response.json({ ready: res.ok }, { status: res.ok ? 200 : 503 });
    } catch {
      return Response.json({ ready: false }, { status: 503 });
    }
  }
  const text = (url.searchParams.get("text") ?? "").trim();
  const lang = url.searchParams.get("lang") === "en" ? "en" : "hi";
  const speed = Math.max(0.5, Math.min(2, Number(url.searchParams.get("speed") ?? "1") || 1));
  if (!text) return Response.json({ error: "empty_text" }, { status: 400 });
  if (text.length > 1200) return Response.json({ error: "too_long" }, { status: 413 });
  try {
    const res = await fetch(`${base()}/tts?lang=${lang}&speed=${speed.toFixed(2)}&text=${encodeURIComponent(text)}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`tts service ${res.status}`);
    return new Response(res.body, { headers: { "Content-Type": "audio/wav", "Cache-Control": "public, max-age=31536000, immutable" } });
  } catch (e) {
    console.info(`[tts] ${e instanceof Error ? e.message.slice(0, 160) : String(e)}`);
    return Response.json({ error: "tts_unavailable" }, { status: 503 });
  }
}
