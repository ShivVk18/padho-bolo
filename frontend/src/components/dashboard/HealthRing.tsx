import { motion, useReducedMotion } from "framer-motion";
import type { HealthStatus } from "@contracts/types";
import { useI18n } from "@/i18n";
import { HEALTH_COLOR, HEALTH_ICON, HEALTH_LABEL } from "./format";

/** Big 0–100 reading-health ring. Colour + icon + label (never colour alone). */
export function HealthRing({ score, status, size = 168 }: { score: number; status: HealthStatus; size?: number }) {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, score));
  const color = HEALTH_COLOR[status];
  const label = t(HEALTH_LABEL[status]);
  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={t("dash_ring_label", { score: clamped, status: label })}
      data-testid="health-ring"
      data-status={status}
      data-color={color}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#F7EFE4" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={reduce ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - clamped / 100) }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="text-2xl leading-none">{HEALTH_ICON[status]}</span>
        <span className="font-heading text-5xl font-bold leading-tight text-ink">{clamped}</span>
        <span className="max-w-[70%] text-center font-heading text-sm leading-tight text-muted">{label}</span>
      </div>
    </div>
  );
}
