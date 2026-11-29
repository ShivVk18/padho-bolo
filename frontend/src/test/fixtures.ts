// Shared test fixtures (LEAD, v3). Use these instead of hand-writing contract objects.
import type { Health } from "@contracts/types";

export function testHealth(over: Partial<Health> = {}): Health {
  return {
    status: "ok",
    whisper: "ready",
    live: "ready",
    llm: "unavailable",
    db: "ok",
    whisper_model: "small",
    live_model: "base",
    asr_mock: false,
    version: "1",
    uptime_sec: 1,
    ...over,
  };
}
