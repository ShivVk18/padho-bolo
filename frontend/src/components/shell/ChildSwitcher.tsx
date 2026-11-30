// Top-bar child switcher (tablet / desktop): avatar + name + ▾ → menu of children + "manage children".
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "@/components/avatars/Avatar";
import { cx } from "@/lib/cx";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";
import { Icon } from "@/components/Icon";

export function ChildSwitcher() {
  const { t } = useI18n();
  const { child, children, selectChild, say } = useApp();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!child) return null;
  return (
    <div ref={box} className="relative" data-testid="child-switcher">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t("web_switch_aria", { name: child.name })}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 items-center gap-2 rounded-full bg-card py-1 pl-1 pr-3 shadow-card transition hover:bg-soft"
      >
        <Avatar id={child.avatar} size={36} />
        <span className="max-w-32 truncate font-heading text-lg font-semibold">{child.name}</span>
        <span aria-hidden="true" className="text-sm">
          ▾
        </span>
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t("web_choose_child")}
          className="absolute right-0 top-full z-40 mt-2 w-64 rounded-card bg-card p-2 shadow-[0_16px_40px_rgba(30,27,46,0.18)]"
        >
          {(children ?? []).map((c) => (
            <button
              key={c.id}
              type="button"
              role="menuitemradio"
              aria-checked={c.id === child.id}
              onClick={() => {
                setOpen(false);
                if (c.id !== child.id) {
                  selectChild(c.id);
                  void say(t("nav_children_chosen", { name: c.name }));
                }
              }}
              className={cx(
                "flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 text-left font-heading text-lg hover:bg-soft",
                c.id === child.id && "bg-primary/15 font-bold",
              )}
            >
              <Avatar id={c.avatar} size={36} />
              <span className="flex-1 truncate">{c.name}</span>
              {c.id === child.id && <span aria-hidden="true"><Icon name="check" /></span>}
            </button>
          ))}
          <Link
            to="/children"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="mt-1 flex min-h-12 items-center gap-2 rounded-2xl border-t border-soft px-3 font-heading text-base text-[#92400E] hover:bg-soft"
          >
            <span aria-hidden="true"><Icon name="users" /></span> {t("web_manage_children")}
          </Link>
        </div>
      )}
    </div>
  );
}
