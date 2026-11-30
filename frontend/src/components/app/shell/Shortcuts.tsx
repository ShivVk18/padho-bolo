// Keyboard shortcuts for the web app: R = replay the page's spoken message, ? = help popover.
// Space / Enter on any button (incl. the big mic) and Esc on dialogs are native / already handled.
import { useEffect, useId, useRef } from "react";
import { useI18n } from "@/i18n";

const ROWS: { keys: string; label: "web_sc_tab" | "web_sc_space" | "web_sc_r" | "web_sc_help" | "web_sc_esc" }[] = [
  { keys: "Tab", label: "web_sc_tab" },
  { keys: "Space / Enter", label: "web_sc_space" },
  { keys: "R", label: "web_sc_r" },
  { keys: "?", label: "web_sc_help" },
  { keys: "Esc", label: "web_sc_esc" },
];

/** "?" button + popover listing the shortcuts (desktop top bar). */
export function ShortcutsHelp({ open, setOpen }: { open: boolean; setOpen: (o: boolean) => void }) {
  const { t } = useI18n();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, setOpen]);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={t("web_shortcuts")}
        title={t("web_shortcuts")}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-card font-heading text-xl font-bold shadow-card hover:bg-soft"
      >
        ?
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label={t("web_shortcuts")}
          className="absolute right-0 top-full z-40 mt-2 w-80 rounded-card bg-card p-5 shadow-[0_16px_40px_rgba(30,27,46,0.18)]"
        >
          <h2 className="mb-3 font-heading text-lg font-bold">⌨️ {t("web_shortcuts")}</h2>
          <dl className="flex flex-col gap-2">
            {ROWS.map((r) => (
              <div key={r.keys} className="flex items-center justify-between gap-3">
                <dt>
                  <kbd className="rounded-lg border border-ink/20 bg-soft px-2 py-0.5 font-mono text-sm">{r.keys}</kbd>
                </dt>
                <dd className="text-right text-base">{t(r.label)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
