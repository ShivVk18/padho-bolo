// Original flat inline-SVG animal avatars (Padho Bolo artwork).
import type { ReactElement } from "react";

import { isAvatarId, type AvatarId } from "./ids";

const INK = "#1E1B2E";

const eyes = (y = 50, dx = 13) => (
  <>
    <circle cx={50 - dx} cy={y} r="4.5" fill={INK} />
    <circle cx={50 + dx} cy={y} r="4.5" fill={INK} />
    <circle cx={50 - dx + 1.5} cy={y - 1.5} r="1.4" fill="#fff" />
    <circle cx={50 + dx + 1.5} cy={y - 1.5} r="1.4" fill="#fff" />
  </>
);
const smile = (y = 66, w = 8) => (
  <path d={`M${50 - w} ${y} Q50 ${y + 7} ${50 + w} ${y}`} stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
);
const cheeks = (y = 62) => (
  <>
    <circle cx="30" cy={y} r="5" fill="#F4A7C0" opacity="0.8" />
    <circle cx="70" cy={y} r="5" fill="#F4A7C0" opacity="0.8" />
  </>
);

const ART: Record<AvatarId, { bg: string; draw: ReactElement }> = {
  lion: {
    bg: "#FEF3C7",
    draw: (
      <>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return <circle key={i} cx={50 + Math.cos(a) * 30} cy={54 + Math.sin(a) * 30} r="13" fill="#D97706" />;
        })}
        <circle cx="50" cy="54" r="28" fill="#FAD565" />
        {eyes(50)}
        <ellipse cx="50" cy="62" rx="6" ry="4.5" fill="#7C3F00" />
        {smile(68, 7)}
        {cheeks(62)}
      </>
    ),
  },
  elephant: {
    bg: "#E0E4FF",
    draw: (
      <>
        <ellipse cx="20" cy="50" rx="17" ry="22" fill="#8E9BFF" />
        <ellipse cx="80" cy="50" rx="17" ry="22" fill="#8E9BFF" />
        <ellipse cx="20" cy="50" rx="10" ry="14" fill="#F4A7C0" />
        <ellipse cx="80" cy="50" rx="10" ry="14" fill="#F4A7C0" />
        <circle cx="50" cy="50" r="27" fill="#A8B2FF" />
        <path d="M44 62 Q44 86 56 88 Q62 88 60 82 Q54 80 55 62 Z" fill="#A8B2FF" />
        {eyes(46, 12)}
        {cheeks(58)}
      </>
    ),
  },
  parrot: {
    bg: "#DCFCE7",
    draw: (
      <>
        <path d="M50 14 Q58 4 64 16 Q56 14 50 22 Z" fill="#EF4444" />
        <circle cx="50" cy="52" r="30" fill="#22C55E" />
        <ellipse cx="50" cy="66" rx="18" ry="14" fill="#86EFAC" />
        {eyes(46, 13)}
        <path d="M43 56 Q50 50 57 56 Q56 70 50 72 Q44 70 43 56 Z" fill="#F59E0B" />
        <path d="M45 62 Q50 66 55 62" stroke="#B45309" strokeWidth="2" fill="none" />
      </>
    ),
  },
  rabbit: {
    bg: "#FDE2E2",
    draw: (
      <>
        <ellipse cx="36" cy="22" rx="9" ry="22" fill="#F7EFE4" stroke="#E5D6C3" strokeWidth="2" />
        <ellipse cx="64" cy="22" rx="9" ry="22" fill="#F7EFE4" stroke="#E5D6C3" strokeWidth="2" />
        <ellipse cx="36" cy="24" rx="4" ry="14" fill="#F4A7C0" />
        <ellipse cx="64" cy="24" rx="4" ry="14" fill="#F4A7C0" />
        <circle cx="50" cy="58" r="28" fill="#FFFFFF" stroke="#E5D6C3" strokeWidth="2" />
        {eyes(54, 11)}
        <path d="M46 63 L54 63 L50 67 Z" fill="#F4A7C0" />
        <path d="M50 67 L50 71 M50 71 Q45 75 42 72 M50 71 Q55 75 58 72" stroke={INK} strokeWidth="2.5" fill="none" strokeLinecap="round" />
        {cheeks(66)}
      </>
    ),
  },
  monkey: {
    bg: "#F7EFE4",
    draw: (
      <>
        <circle cx="20" cy="52" r="12" fill="#A16207" />
        <circle cx="80" cy="52" r="12" fill="#A16207" />
        <circle cx="20" cy="52" r="6" fill="#FCD9B6" />
        <circle cx="80" cy="52" r="6" fill="#FCD9B6" />
        <circle cx="50" cy="52" r="29" fill="#A16207" />
        <path d="M30 52 Q30 34 42 38 Q50 42 58 38 Q70 34 70 52 Q72 76 50 78 Q28 76 30 52 Z" fill="#FCD9B6" />
        {eyes(50, 10)}
        <circle cx="46" cy="60" r="1.8" fill={INK} />
        <circle cx="54" cy="60" r="1.8" fill={INK} />
        {smile(66, 9)}
      </>
    ),
  },
  cat: {
    bg: "#FEF3C7",
    draw: (
      <>
        <path d="M24 40 L28 12 L46 30 Z" fill="#F59E0B" />
        <path d="M76 40 L72 12 L54 30 Z" fill="#F59E0B" />
        <path d="M29 34 L31 20 L40 30 Z" fill="#F4A7C0" />
        <path d="M71 34 L69 20 L60 30 Z" fill="#F4A7C0" />
        <circle cx="50" cy="54" r="29" fill="#F59E0B" />
        <path d="M40 30 Q50 26 60 30 L56 36 Q50 33 44 36 Z" fill="#D97706" />
        {eyes(50, 12)}
        <path d="M46 59 L54 59 L50 63 Z" fill="#F4A7C0" />
        <path d="M50 63 Q46 68 42 66 M50 63 Q54 68 58 66" stroke={INK} strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d="M22 58 L36 60 M22 66 L36 64 M78 58 L64 60 M78 66 L64 64" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
  },
};

export function Avatar({ id, size = 64, className, label }: { id: string; size?: number; className?: string; label?: string }) {
  const art = ART[isAvatarId(id) ? id : "elephant"];
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <circle cx="50" cy="50" r="50" fill={art.bg} />
      {art.draw}
    </svg>
  );
}
