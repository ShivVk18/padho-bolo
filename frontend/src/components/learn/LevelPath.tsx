// Seam (owned by Agent 3; LEAD stub). Playful stepping-stone path for levels 1..5.
// Used by Home (Agent 3) and the Dashboard header (Agent 4).
export interface LevelPathProps {
  level: number;
  /** 0..1 progress toward the next level */
  progress: number;
  compact?: boolean;
}

export function LevelPath({ level }: LevelPathProps) {
  return <p className="font-heading text-lg">⭐ {level} / 5</p>;
}
