// Header chip for the in-browser Whisper model: download progress, then "ready" (hidden when it is off).
// Tapping it opens Settings, where the model is switched on or off.
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { useI18n } from "@/i18n";
import { useBrowserAI } from "@/lib/browserAI";

export function ModelPill() {
  const { t } = useI18n();
  const st = useBrowserAI((s) => s.asr);
  const pct = useBrowserAI((s) => Math.round(s.progress.asr * 100));
  if (st !== "downloading" && st !== "ready" && st !== "error") return null;
  const look =
    st === "ready"
      ? { bg: "#DCFCE7", text: t("nav_asr_ready") }
      : st === "error"
        ? { bg: "#FEE2E2", text: t("nav_asr_error") }
        : { bg: "#FEF3C7", text: t("nav_asr_downloading", { pct }) };
  return (
    <Link
      href="/settings"
      role="status"
      aria-live="polite"
      data-testid="model-pill"
      data-state={st}
      className="relative inline-flex max-w-full items-center gap-1.5 overflow-hidden truncate rounded-full px-2.5 py-0.5 text-sm font-semibold text-ink"
      style={{ background: look.bg }}
    >
      {st === "downloading" && (
        <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-[#FCD34D]/60 transition-[width]" style={{ width: `${pct}%` }} />
      )}
      <span className="relative inline-flex items-center gap-1.5">
        <Icon name="headphones" size={14} />
        <span className="truncate">{look.text}</span>
      </span>
    </Link>
  );
}
