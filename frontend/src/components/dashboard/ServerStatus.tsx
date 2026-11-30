import type { ReactNode } from "react";
// Settings: friendly server status panel (GET /api/health) + spoken two-step "delete all data".
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pill } from "@/components/ui";
import { useI18n, type MessageKey } from "@/i18n";
import { api } from "@/lib/api";
import { useApp } from "@/state/context";
import { formatUptime, overallKey } from "./format";
import { Icon } from "@/components/Icon";

type Dot = "ok" | "wait" | "bad" | "off";
const DOT_COLOR: Record<Dot, string> = { ok: "#22C55E", wait: "#F59E0B", bad: "#EF4444", off: "#9CA3AF" };
const DOT_ICON: Record<Dot, string> = { ok: "✓", wait: "…", bad: "!", off: "–" };

function Row({ icon, label, value, dot, testId }: { icon: ReactNode; label: string; value: string; dot: Dot; testId: string }) {
  return (
    <li className="flex min-h-12 items-center gap-3" data-testid={testId} data-dot={dot}>
      <span className="text-2xl" aria-hidden="true">
        {icon}
      </span>
      <span className="flex-1 font-heading text-lg leading-tight">{label}</span>
      <span className="flex items-center gap-2 text-right font-heading text-base">
        <span
          aria-hidden="true"
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white"
          style={{ background: DOT_COLOR[dot] }}
        >
          {DOT_ICON[dot]}
        </span>
        {value}
      </span>
    </li>
  );
}

const ASR_TEXT: Record<string, MessageKey> = {
  ready: "dash_srv_ready",
  loading: "dash_srv_loading",
  error: "dash_srv_error",
  disabled: "dash_srv_disabled",
};
const ASR_DOT: Record<string, Dot> = { ready: "ok", loading: "wait", error: "bad", disabled: "off" };

export function ServerStatusPanel() {
  const { t } = useI18n();
  const { demo, say } = useApp();
  const q = useQuery({
    queryKey: ["health", "settings"],
    queryFn: () => api.health(),
    enabled: !demo,
    retry: false,
    refetchInterval: 15000,
  });
  const h = q.data;
  const state = demo ? t("dash_srv_demo") : q.isLoading ? t("dash_srv_checking") : t(overallKey(q.isError ? null : h));

  return (
    <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card" data-testid="server-status" aria-live="polite">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 font-heading text-xl font-semibold"><Icon name="server" /> {t("dash_srv_title")}</h2>
        <button
          type="button"
          onClick={() => void say(t("dash_srv_speak", { state }))}
          aria-label={t("dash_listen", { label: t("dash_srv_title") })}
          className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-soft text-xl"
        >
          <span aria-hidden="true"><Icon name="speaker" /></span>
        </button>
      </div>
      <p className="font-heading text-lg" data-testid="server-overall">
        {state}
      </p>
      {!demo && (
        <ul className="flex flex-col gap-1">
          <Row
            testId="srv-backend"
            icon={<Icon name="plug" />}
            label={t("dash_srv_backend")}
            value={q.isLoading ? t("dash_srv_checking") : h && !q.isError ? t("dash_srv_on") : t("dash_srv_off")}
            dot={q.isLoading ? "wait" : h && !q.isError ? "ok" : "bad"}
          />
          {h && !q.isError && (
            <>
              <Row
                testId="srv-whisper"
                icon={<Icon name="ear" />}
                label={t("dash_srv_whisper", { model: h.whisper_model })}
                value={t(ASR_TEXT[h.whisper])}
                dot={ASR_DOT[h.whisper]}
              />
              <Row
                testId="srv-live"
                icon={<Icon name="zap" />}
                label={t("dash_srv_live", { model: h.live_model })}
                value={t(ASR_TEXT[h.live])}
                dot={ASR_DOT[h.live]}
              />
              <Row
                testId="srv-llm"
                icon={<Icon name="idea" />}
                label={t("dash_srv_llm")}
                value={h.llm === "available" ? t("dash_srv_llm_yes") : t("dash_srv_llm_no")}
                dot={h.llm === "available" ? "ok" : "off"}
              />
              <Row
                testId="srv-db"
                icon={<Icon name="database" />}
                label={t("dash_srv_db")}
                value={h.db === "ok" ? t("dash_srv_db_ok") : t("dash_srv_db_error")}
                dot={h.db === "ok" ? "ok" : "bad"}
              />
              {h.asr_mock && (
                <li className="rounded-2xl bg-sunshine/40 px-3 py-2 text-sm font-semibold" data-testid="srv-mock">
                  <Icon name="flask" /> {t("dash_srv_mock")}
                </li>
              )}
              <li className="pt-1 text-sm text-muted" data-testid="srv-version">
                {(() => {
                  const u = formatUptime(h.uptime_sec);
                  return t("dash_srv_version", { v: h.version, uptime: t(u.key, { n: u.n }) });
                })()}
              </li>
            </>
          )}
        </ul>
      )}
      {!demo && (
        <Pill tone="soft" onClick={() => void q.refetch()} icon={<span aria-hidden="true"><Icon name="refresh" /></span>}>
          {t("dash_srv_refresh")}
        </Pill>
      )}
    </section>
  );
}

/** Delete everything, with a spoken two-step confirmation. */
export function DeleteAllData({ onDeleted }: { onDeleted: () => void }) {
  const { t } = useI18n();
  const { deleteAll, say } = useApp();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [busy, setBusy] = useState(false);

  if (step === 0)
    return (
      <Pill
        tone="danger"
        icon={<span aria-hidden="true"><Icon name="trash" /></span>}
        onClick={() => {
          setStep(1);
          void say(t("deleteConfirm"));
        }}
        data-testid="delete-start"
      >
        {t("deleteAll")}
      </Pill>
    );

  const message = step === 1 ? t("deleteConfirm") : t("dash_del_step2");
  return (
    <div role="alertdialog" aria-label={message} className="flex flex-col gap-3" data-testid={`delete-step-${step}`}>
      <p className="font-heading text-lg">
        {step === 2 ? "⚠️ " : ""}
        {message}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Pill tone="soft" className="flex-1" onClick={() => setStep(0)}>
          {t("deleteNo")}
        </Pill>
        {step === 1 ? (
          <Pill
            tone="danger"
            className="flex-1"
            onClick={() => {
              setStep(2);
              void say(t("dash_del_step2"));
            }}
          >
            {t("dash_del_continue")}
          </Pill>
        ) : (
          <Pill
            tone="danger"
            className="flex-1"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await deleteAll();
                void say(t("deleted"));
                onDeleted();
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name="trash" /> {t("dash_del_final")}
          </Pill>
        )}
      </div>
    </div>
  );
}
