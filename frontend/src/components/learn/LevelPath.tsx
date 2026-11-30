// Seam (owned by Agent 3). Playful stepping-stone path for levels 1..5.
// Used by Home (Agent 3) and the Dashboard header (Agent 4). Keep the prop interface.
import { motion, useReducedMotion } from "framer-motion";
import { Owl } from "@/components/decor";
import { useI18n } from "@/i18n";
import { Icon } from "@/components/Icon";

export interface LevelPathProps {
  level: number;
  /** 0..1 progress toward the next level */
  progress: number;
  compact?: boolean;
}

const MAX = 5;
// Gentle zig-zag: stones step up and down like a path across a stream.
const LIFT = [0, -10, 4, -14, -2];

export function LevelPath({ level, progress, compact = false }: LevelPathProps) {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const lv = Math.min(MAX, Math.max(1, Math.round(level || 1)));
  const top = lv >= MAX;
  const done = top ? 3 : Math.min(3, Math.max(0, Math.round((progress || 0) * 3)));
  const stone = compact ? 36 : 52;
  const owl = compact ? 34 : 56;

  return (
    <div
      role="img"
      aria-label={t("learn_levelPathLabel", { n: lv, done })}
      data-testid="level-path"
      data-level={lv}
      className={compact ? "flex flex-col gap-1" : "flex flex-col gap-3 rounded-card bg-card p-4 shadow-card"}
    >
      {!compact && (
        <p className="font-heading text-xl font-semibold" aria-hidden="true">
          <Icon name="mountain" /> {t("learn_levelOf", { n: lv })}
        </p>
      )}
      <ol className="flex min-w-0 items-end justify-between gap-1" aria-hidden="true" style={{ paddingTop: compact ? owl * 0.7 : owl * 0.85 }}>
        {Array.from({ length: MAX }, (_, i) => {
          const n = i + 1;
          const state = n < lv ? "done" : n === lv ? "current" : "future";
          return (
            <li
              key={n}
              data-stone={n}
              data-state={state}
              className="relative flex min-w-0 flex-1 justify-center"
              style={{ transform: `translateY(${compact ? LIFT[i] / 2 : LIFT[i]}px)` }}
            >
              {state === "current" && (
                <motion.span
                  className="absolute left-1/2 -translate-x-1/2"
                  style={{ bottom: stone - 6 }}
                  initial={reduce ? false : { y: -12, opacity: 0 }}
                  animate={reduce ? undefined : { y: [0, -4, 0], opacity: 1 }}
                  transition={reduce ? undefined : { duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                >
                  <Owl mood="happy" size={owl} />
                </motion.span>
              )}
              <span
                className={[
                  "flex items-center justify-center rounded-[45%] font-heading font-bold",
                  compact ? "text-base" : "text-xl",
                  state === "done" && "bg-correct text-white",
                  state === "current" && "bg-primary text-on-primary ring-4 ring-sunshine",
                  state === "future" && "bg-soft text-muted",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{ width: stone, maxWidth: "100%", height: stone * 0.78 }}
              >
                {state === "done" ? "★" : n}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex items-center gap-2" aria-hidden="true">
        <span className={compact ? "text-xs text-muted" : "text-sm text-muted"}>
          {top ? `🏆 ${t("learn_levelTop")}` : t("learn_toNext")}
        </span>
        {!top && (
          <span className="flex gap-1.5" data-testid="level-progress" data-done={done}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`inline-block rounded-full ${compact ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} ${i < done ? "bg-primary" : "bg-soft"}`}
              />
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
