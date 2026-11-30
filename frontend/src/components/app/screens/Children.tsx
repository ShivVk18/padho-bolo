import { useState } from "react";
import { Navigate, useNavigate } from "@/lib/router";
import type { Child } from "@contracts/types";
import { Avatar } from "@/components/avatars/Avatar";
import { ConfirmDialog } from "@/components/app/shell/ConfirmDialog";
import { ErrorState } from "@/components/app/shell/QueryState";
import { useScreenMeta } from "@/components/app/shell/screenMeta";
import { NoVoiceNote } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n, type MessageKey } from "@/i18n";
import { useApp } from "@/state/context";
import { Icon } from "@/components/Icon";

/** /children — choose, add or remove children with big avatar cards. */
export default function Children() {
  const { t } = useI18n();
  const { children, child, selectChild, removeChild, say, demo } = useApp();
  const navigate = useNavigate();
  const [removing, setRemoving] = useState<Child | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);
  const spoken = t("nav_children_speak");
  useSpeakOnEnter(spoken);
  useScreenMeta({ title: t("nav_title_children"), speak: spoken });

  if (children && children.length === 0) return <Navigate to="/setup" replace />;
  const list = children ?? [];

  const choose = (c: Child) => {
    selectChild(c.id);
    void say(t("nav_children_chosen", { name: c.name }));
    navigate("/home");
  };

  const confirmRemove = async () => {
    if (!removing) return;
    const gone = removing;
    setBusy(true);
    setFailed(null);
    try {
      await removeChild(gone.id);
      setRemoving(null);
      void say(t("nav_children_removed", { name: gone.name }));
    } catch (e) {
      setRemoving(null);
      setFailed(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-5" data-testid="children-screen">
      <h1 className="font-heading text-3xl font-bold">{t("nav_children_q")}</h1>
      <NoVoiceNote text={spoken} />
      {failed !== null && <ErrorState compact error={failed} onRetry={() => setFailed(null)} />}

      <ul className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2">
        {list.map((c) => {
          const selected = child?.id === c.id;
          return (
            <li key={c.id} className="relative">
              <button
                type="button"
                onClick={() => choose(c)}
                aria-label={t("nav_children_choose", { name: c.name })}
                aria-pressed={selected}
                data-testid={`child-card-${c.id}`}
                className={`flex min-h-36 w-full flex-col items-center justify-center gap-2 rounded-card bg-card p-4 shadow-card transition active:scale-[0.98] ${
                  selected ? "ring-4 ring-primary" : ""
                }`}
              >
                <Avatar id={c.avatar} size={84} />
                <span className="font-heading text-2xl font-bold">{c.name}</span>
                <span className="text-muted">
                  {t("gradeLabel", { n: c.grade })} · {t(`readLangName_${c.reading_language}` as MessageKey)}
                </span>
                {selected && (
                  <span className="rounded-full bg-primary/20 px-3 py-0.5 text-sm font-semibold text-[#B45309]">
                    <Icon name="star" /> {t("nav_children_selected")}
                  </span>
                )}
              </button>
              {!demo && (
                <button
                  type="button"
                  onClick={() => setRemoving(c)}
                  aria-label={t("nav_children_remove", { name: c.name })}
                  title={t("nav_children_remove", { name: c.name })}
                  className="absolute right-2 top-2 inline-flex h-12 w-12 items-center justify-center rounded-full bg-soft text-xl transition hover:bg-[#FDE2E2] active:scale-95"
                >
                  <span aria-hidden="true"><Icon name="trash" /></span>
                </button>
              )}
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => navigate("/setup")}
            disabled={demo}
            className="flex min-h-36 w-full flex-col items-center justify-center gap-2 rounded-card border-4 border-dashed border-periwinkle bg-card/60 p-4 font-heading text-xl font-semibold transition active:scale-[0.98] disabled:opacity-50"
          >
            <span aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-full bg-periwinkle text-4xl text-ink">
              +
            </span>
            {t("nav_children_add")}
          </button>
        </li>
      </ul>

      {removing && (
        <ConfirmDialog
          title={t("nav_children_remove", { name: removing.name })}
          speak={t("nav_children_remove_q", { name: removing.name })}
          yesLabel={t("nav_children_remove_yes")}
          busy={busy}
          onYes={() => void confirmRemove()}
          onNo={() => setRemoving(null)}
        >
          <Avatar id={removing.avatar} size={72} />
          <p className="font-heading text-lg">{t("nav_children_remove_q", { name: removing.name })}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
