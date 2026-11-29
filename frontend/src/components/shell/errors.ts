import { ApiClientError } from "@/lib/api";
import { translate, type Lang } from "@/i18n";

/** Friendly, speakable message for any error thrown by `backend` / `api`. */
export function errorMessage(error: unknown, lang: Lang): string {
  if (error instanceof ApiClientError) {
    if (error.isNetwork) return translate(lang, "nav_err_network");
    const msg = lang === "hi" ? error.message_hi : error.message_en;
    if (msg) return msg;
    if (error.status === 404) return translate(lang, "nav_err_missing");
  }
  if (error instanceof Error && /not_found/.test(error.message)) return translate(lang, "nav_err_missing");
  return translate(lang, "errorGeneric");
}
