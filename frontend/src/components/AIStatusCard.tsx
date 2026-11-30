"use client";
// Settings: is Gemini wording on? (Next.js route /api/ai/status; the key never reaches the browser.)
import { useEffect, useState } from "react";
import { aiAvailable } from "@/lib/ai/client";
import { useI18n } from "@/i18n";
import { Icon } from "@/components/Icon";

export function AIStatusCard() {
  const { t } = useI18n();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    void aiAvailable().then((v) => alive && setOn(v));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <section className="flex flex-col gap-2 rounded-card bg-card p-5 shadow-card md:p-6" data-testid="ai-cloud" data-state={on === null ? "checking" : on ? "on" : "off"}>
      <h2 className="font-heading text-xl font-semibold">
        <Icon name="sparkles" /> {t("ai_cloud_title")}
      </h2>
      {on !== null && (
        <p className="flex items-start gap-2">
          <span aria-hidden="true" className={`mt-2 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${on ? "bg-correct" : "bg-skipped"}`} />
          <span>{t(on ? "ai_cloud_on" : "ai_cloud_off")}</span>
        </p>
      )}
      <p className="text-sm text-muted">
        <Icon name="lock" /> {t("ai_cloud_privacy")}
      </p>
    </section>
  );
}
