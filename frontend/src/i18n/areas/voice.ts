// i18n strings owned by Agent 2 — live reading, checking, fallbacks.
// Add keys to BOTH objects (Hindi is the source of truth; English must have every key).
// Warm tone, simple Hindi, never "fail". Placeholders use {name}.
export const voiceHi = {
} as const;

export const voiceEn: Record<keyof typeof voiceHi, string> = {
};
