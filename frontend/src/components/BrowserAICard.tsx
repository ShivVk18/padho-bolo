// Settings: opt-in open AI models that run in this browser (speech + stories), with download progress.
import { disable, enable, MODEL_SIZE_MB, useBrowserAI, type Task } from "@/lib/browserAI";
import { Pill } from "@/components/ui";
import { useI18n, type MessageKey } from "@/i18n";
import { cx } from "@/lib/cx";
import { Icon } from "@/components/Icon";

const ROWS: { task: Task; icon: string; title: MessageKey; body: MessageKey }[] = [
  { task: "asr", icon: "🎧", title: "ai_asr_title", body: "ai_asr_body" },
  { task: "llm", icon: "✍️", title: "ai_llm_title", body: "ai_llm_body" },
];

export function BrowserAICard() {
  const { t } = useI18n();
  const s = useBrowserAI();
  return (
    <section className="flex flex-col gap-4 rounded-card bg-card p-5 shadow-card md:p-6" data-testid="browser-ai">
      <div>
        <h2 className="font-heading text-xl font-semibold"><Icon name="brain" /> {t("ai_title")}</h2>
        <p className="text-sm text-muted">{t("ai_sub")}</p>
      </div>
      {ROWS.map((r) => {
        const st = s[r.task];
        const pct = Math.round(s.progress[r.task] * 100);
        return (
          <div key={r.task} className="flex flex-col gap-2 rounded-2xl bg-soft p-4" data-testid={`ai-${r.task}`} data-state={st}>
            <div className="flex items-start gap-3">
              <span aria-hidden="true" className="text-2xl">{r.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="font-heading text-lg font-semibold">{t(r.title)}</p>
                <p className="text-sm text-muted">{t(r.body)}</p>
              </div>
              <span
                className={cx(
                  "shrink-0 rounded-full px-3 py-1 text-sm font-semibold",
                  st === "ready" ? "bg-band-green" : st === "error" || st === "unsupported" ? "bg-band-red" : "bg-card",
                )}
              >
                {st === "ready"
                  ? `✓ ${t("ai_ready")}${s.device ? ` · ${s.device === "webgpu" ? "GPU" : "CPU"}` : ""}`
                  : st === "downloading"
                    ? `⏳ ${pct}%`
                    : st === "error"
                      ? t("ai_error")
                      : st === "unsupported"
                        ? t("ai_unsupported")
                        : t("ai_off")}
              </span>
            </div>
            {st === "downloading" && (
              <div className="h-2.5 overflow-hidden rounded-full bg-card" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
              </div>
            )}
            {(st === "off" || st === "error") && (
              <Pill tone="soft" className="self-start" onClick={() => void enable(r.task)}>
                ⬇️ {t("ai_enable", { mb: MODEL_SIZE_MB[r.task] })}
              </Pill>
            )}
            {st === "ready" && (
              <button type="button" className="self-start text-sm text-muted underline" onClick={() => disable(r.task)}>
                {t("ai_dont_autoload")}
              </button>
            )}
          </div>
        );
      })}
      <p className="text-sm text-muted"><Icon name="lock" /> {t("ai_privacy")}</p>
    </section>
  );
}
