// GET /api/tts?lang=hi|en&text=…&speed=1 → audio/wav spoken by the open-weight Kokoro model
// (one consistent female voice per language). GET /api/tts?warm=1 loads the model ahead of time.
// Errors answer 503 so the app falls back to the browser's own (female) voice.
import { loadKokoro, synthesize, type TtsLang } from "@/lib/speech/kokoro.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("warm")) {
    try {
      await loadKokoro();
      return Response.json({ ready: true });
    } catch (e) {
      return Response.json({ ready: false, error: e instanceof Error ? e.message.slice(0, 200) : "load_failed" }, { status: 503 });
    }
  }
  const text = (url.searchParams.get("text") ?? "").trim();
  const lang: TtsLang = url.searchParams.get("lang") === "en" ? "en" : "hi";
  const speed = Number(url.searchParams.get("speed") ?? "1") || 1;
  if (!text) return Response.json({ error: "empty_text" }, { status: 400 });
  if (text.length > 1200) return Response.json({ error: "too_long" }, { status: 413 });
  try {
    const wav = await synthesize(text, lang, speed);
    return new Response(new Uint8Array(wav), {
      headers: { "Content-Type": "audio/wav", "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch (e) {
    console.info(`[tts] synthesis failed (${e instanceof Error ? e.message.slice(0, 160) : String(e)})`);
    return Response.json({ error: "tts_unavailable" }, { status: 503 });
  }
}
