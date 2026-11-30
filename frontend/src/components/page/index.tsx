// Responsive page building blocks used by every screen (one component tree for phone, tablet, desktop).
// Grid: 12 columns on desktop (lg), 24px gap; everything stacks on phones.
import { useEffect, useState, type ElementType, type HTMLAttributes, type ReactNode } from "react";
import type { Band } from "@contracts/types";
import { WavyUnderline } from "@/components/decor";
import { cx } from "@/lib/cx";
import { useI18n } from "@/i18n";
import { speaker } from "@/lib/tts";
import { useApp } from "@/state/context";
import { Icon } from "@/components/Icon";


/** Centred content column. `narrow` for forms / single-card screens (max 640px), else max 1200px. */
export function PageContainer({
  children,
  width = "wide",
  className,
  ...rest
}: { children: ReactNode; width?: "wide" | "narrow" | "reading"; className?: string } & HTMLAttributes<HTMLDivElement>) {
  const max = width === "narrow" ? "max-w-xl" : width === "reading" ? "max-w-[1240px]" : "max-w-[1200px]";
  return (
    <div className={cx("mx-auto flex w-full flex-1 flex-col gap-5 lg:gap-6", max, className)} {...rest}>
      {children}
    </div>
  );
}

/** Page header row: H1 (+ optional leading avatar, wavy underline), one-line subtitle, actions on the right (below on phones). */
export function PageHeader({
  title,
  subtitle,
  actions,
  leading,
  wavy = false,
  srOnly = false,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  leading?: ReactNode;
  wavy?: boolean;
  /** keep the H1 for screen readers / focus but hide it visually (phone screens that show the title in the top bar) */
  srOnly?: boolean;
}) {
  if (srOnly) return <h1 className="sr-only">{title}</h1>;
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between" data-testid="page-header">
      <div className="flex min-w-0 items-center gap-4">
        {leading}
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-bold leading-tight md:text-[36px] lg:text-[40px]">
            {wavy ? <WavyUnderline color="#F59E0B">{title}</WavyUnderline> : title}
          </h1>
          {subtitle && <p className="mt-1 font-heading text-lg text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3 md:justify-end">{actions}</div>}
    </header>
  );
}

/** White card, 24px radius, soft shadow. */
export function Card<T extends ElementType = "section">({
  as,
  className,
  children,
  ...rest
}: { as?: T; className?: string; children?: ReactNode } & Omit<HTMLAttributes<HTMLElement>, "className" | "children">) {
  const Tag = (as ?? "section") as ElementType;
  return (
    <Tag className={cx("min-w-0 rounded-card bg-card p-5 shadow-card md:p-6 lg:p-7", className)} {...rest}>
      {children}
    </Tag>
  );
}

export function CardTitle({ children, icon, action }: { children: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 font-heading text-xl font-bold">
        {icon && <span aria-hidden="true">{icon}</span>}
        {children}
      </h2>
      {action}
    </div>
  );
}

/** Icon + big number + small label (+ optional spoken text). */
export function StatTile({
  icon,
  value,
  label,
  sub,
  speak,
  className,
  children,
  testId,
}: {
  icon: ReactNode;
  value: ReactNode;
  label: string;
  sub?: ReactNode;
  speak?: string;
  className?: string;
  children?: ReactNode;
  testId?: string;
}) {
  return (
    <Card className={cx("flex flex-col gap-2", className)} data-testid={testId}>
      <div className="flex items-start justify-between gap-2">
        <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-2xl bg-soft text-2xl">
          {icon}
        </span>
        {speak && <ListenButton text={speak} variant="icon" label={label} />}
      </div>
      <p className="font-heading text-4xl font-bold leading-none">{value}</p>
      <p className="font-heading text-base font-semibold text-muted">
        {label}
        {sub && <span className="font-normal"> · {sub}</span>}
      </p>
      {children}
    </Card>
  );
}

/** Illustration + title + subtitle + actions. Side by side on desktop, stacked on phones. */
export function EmptyState({
  illustration,
  title,
  subtitle,
  actions,
  children,
  testId,
}: {
  illustration: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  testId?: string;
}) {
  return (
    <Card
      className="relative mx-auto grid w-full max-w-[880px] items-center gap-6 overflow-hidden text-center md:grid-cols-[minmax(0,280px)_1fr] md:text-left"
      data-testid={testId}
    >
      <div className="flex justify-center">{illustration}</div>
      <div className="flex flex-col items-center gap-4 md:items-start">
        <h1 className="font-heading text-3xl font-bold leading-tight md:text-4xl">{title}</h1>
        {subtitle && <p className="font-heading text-xl text-muted">{subtitle}</p>}
        {children}
        {actions && <div className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap md:w-auto">{actions}</div>}
      </div>
    </Card>
  );
}

function SpeakerGlyph({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7" />
      <path d="M19 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  );
}

/**
 * THE listen button. One `primary`/`outline` per screen, next to the message it reads.
 * `icon` = small secondary 44px icon button (top bar, KPI tiles).
 */
export function ListenButton({
  text,
  label,
  variant = "outline",
  className,
  testId,
}: {
  text: string;
  label?: string;
  variant?: "primary" | "outline" | "icon";
  className?: string;
  testId?: string;
}) {
  const { t } = useI18n();
  const { say } = useApp();
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => speaker.onSpeakingChange(setSpeaking), []);
  const name = label ?? t("web_listen");
  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={() => void say(text)}
        aria-label={name}
        title={name}
        data-testid={testId}
        className={cx(
          "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card text-ink shadow-card transition hover:bg-soft active:scale-95",
          speaking && "ring-4 ring-sunshine",
          className,
        )}
      >
        <SpeakerGlyph size={22} />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => void say(text)}
      aria-label={label ? `${t("web_listen")}: ${label}` : t("web_listen")}
      data-testid={testId ?? "listen-button"}
      className={cx(
        "inline-flex min-h-16 items-center justify-center gap-3 rounded-full px-7 font-heading text-xl font-semibold transition active:scale-[0.97]",
        variant === "primary"
          ? "bg-periwinkle text-ink shadow-card hover:brightness-95"
          : "border-2 border-ink/15 bg-card text-ink hover:border-periwinkle hover:bg-[#EEF0FF]",
        speaking && "ring-4 ring-sunshine",
        className,
      )}
    >
      <SpeakerGlyph />
      {t("web_listen")}
    </button>
  );
}

const BAND_LOOK: Record<Band, { bg: string; ring: string; icon: string; key: "web_band_green" | "web_band_yellow" | "web_band_red" }> = {
  green: { bg: "#DCFCE7", ring: "#15803D", icon: "●", key: "web_band_green" },
  yellow: { bg: "#FEF3C7", ring: "#B45309", icon: "◐", key: "web_band_yellow" },
  red: { bg: "#FDE2E2", ring: "#B91C1C", icon: "○", key: "web_band_red" },
};

/** Band chip: colour + icon + word (never colour alone). */
export function BandChip({ band }: { band: Band }) {
  const { t } = useI18n();
  const look = BAND_LOOK[band];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold text-ink"
      style={{ background: look.bg, boxShadow: `inset 0 0 0 2px ${look.ring}` }}
      data-band={band}
    >
      <span aria-hidden="true" style={{ color: look.ring }}>
        {look.icon}
      </span>
      {t(look.key)}
    </span>
  );
}

/** Small "Level n" chip. */
export function LevelChip({ level }: { level: number }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF0FF] px-3 py-1 text-sm font-semibold text-ink">
      <span aria-hidden="true"><Icon name="star" /></span> {t("web_level_chip", { n: level })}
    </span>
  );
}

/** Horizontal scroll inside the card for wide tables / charts (the page itself never scrolls sideways). */
export function ScrollX({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="-mx-1 overflow-x-auto px-1" role={label ? "region" : undefined} aria-label={label} tabIndex={label ? 0 : undefined}>
      {children}
    </div>
  );
}
