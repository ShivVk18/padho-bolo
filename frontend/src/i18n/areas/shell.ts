// i18n strings owned by Agent 1 — navigation, shell, children, result, 404.
// Add keys to BOTH objects (Hindi is the source of truth; English must have every key).
// Warm tone, simple Hindi, never "fail". Placeholders use {name}.
export const shellHi = {
} as const;

export const shellEn: Record<keyof typeof shellHi, string> = {
};
