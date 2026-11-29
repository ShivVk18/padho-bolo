// i18n strings owned by Agent 3 — practice, levels, home.
// Add keys to BOTH objects (Hindi is the source of truth; English must have every key).
// Warm tone, simple Hindi, never "fail". Placeholders use {name}.
export const learnHi = {
} as const;

export const learnEn: Record<keyof typeof learnHi, string> = {
};
