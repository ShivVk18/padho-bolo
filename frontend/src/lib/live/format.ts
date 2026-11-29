/** mm:ss for the reading timer. */
export function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Parent-facing text for a failed check (server messages are already simple Hindi / English). */
export function errorText(e: unknown, lang: "hi" | "en", fallback: string): string {
  const m = e as { message_hi?: string; message_en?: string; isNetwork?: boolean } | null;
  if (!m || typeof m !== "object" || m.isNetwork) return fallback;
  return (lang === "hi" ? m.message_hi : m.message_en) || fallback;
}
