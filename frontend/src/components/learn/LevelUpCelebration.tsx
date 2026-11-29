// Seam (owned by Agent 3; LEAD stub renders nothing). Full-screen level-up celebration:
// confetti, celebrating owl, spoken "बधाई हो! {name} अब लेवल {n} पर है!". Shown ONCE per attemptId
// (Agent 3 remembers seen ids). Result screen (Agent 1) renders it when result.level_change?.direction === "up".
export interface LevelUpCelebrationProps {
  childName: string;
  level: number;
  attemptId: string;
  onDone?: () => void;
}

export function LevelUpCelebration(_props: LevelUpCelebrationProps) {
  return null;
}
