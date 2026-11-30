// Reusable loading / error states for TanStack Query (and any async data).
//   <QueryState query={q} skeleton={<Skeleton className="h-48" />}>{(data) => <View data={data} />}</QueryState>
//   <ErrorState error={err} onRetry={() => q.refetch()} />
// Errors are SPOKEN (useSpeakOnEnter) and shown with the owl, a replay speaker and a big retry button.
import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Owl } from "@/components/decor";
import { NoVoiceNote, Pill } from "@/components/ui";
import { ListenButton } from "@/components/page";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { errorMessage } from "./errors";
import { Icon } from "@/components/Icon";

/** Grey placeholder block (pulses unless the user prefers reduced motion). */
export function Skeleton({ className = "h-24" }: { className?: string }) {
  return <div aria-hidden="true" data-testid="skeleton" className={`w-full rounded-card bg-soft motion-safe:animate-pulse ${className}`} />;
}

/** A screen-shaped skeleton: big circle + a few cards. Announces "loading" to screen readers. */
export function ScreenSkeleton({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-1 flex-col items-center gap-4 pt-2" role="status" aria-label={label ?? t("loading")}>
      <div aria-hidden="true" className="h-48 w-48 rounded-full bg-soft motion-safe:animate-pulse" />
      <Skeleton className="h-20" />
      <Skeleton className="h-40" />
      <Skeleton className="h-16" />
    </div>
  );
}

export function ErrorState({
  error,
  message,
  onRetry,
  speak = true,
  compact = false,
}: {
  error?: unknown;
  /** overrides the message derived from `error` */
  message?: string;
  onRetry?: () => void;
  speak?: boolean;
  compact?: boolean;
}) {
  const { t, lang } = useI18n();
  const text = message ?? errorMessage(error, lang);
  useSpeakOnEnter(text, speak);
  return (
    <div
      role="alert"
      data-testid="error-state"
      className={`flex flex-col items-center gap-4 text-center ${compact ? "rounded-card bg-card p-4 shadow-card" : "flex-1 justify-center py-6"}`}
    >
      {!compact && <Owl mood="thinking" size={130} />}
      <div className="flex w-full items-center gap-3 rounded-card bg-card p-4 text-left shadow-card">
        <p className="flex-1 font-heading text-xl">{text}</p>
        <ListenButton text={text} />
      </div>
      <NoVoiceNote text={text} />
      {onRetry && (
        <Pill className="w-full" onClick={onRetry} icon={<span aria-hidden="true"><Icon name="refresh" /></span>}>
          {t("nav_retry")}
        </Pill>
      )}
    </div>
  );
}

/** Renders skeleton while loading, a spoken ErrorState with retry on error, else `children(data)`. */
export function QueryState<T>({
  query,
  skeleton,
  children,
}: {
  query: Pick<UseQueryResult<T>, "data" | "error" | "isPending" | "isError" | "refetch">;
  skeleton?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <>{skeleton ?? <ScreenSkeleton />}</>;
  if (query.isError || query.data === undefined) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <>{children(query.data)}</>;
}
