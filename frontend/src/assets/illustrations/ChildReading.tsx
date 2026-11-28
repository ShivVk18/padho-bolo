import { ill } from "./colors";
import type { IllustrationProps } from "./HeroMotherChild";

/** Original flat illustration: a child sitting cross-legged, reading a book aloud. */
export function ChildReading({ className }: IllustrationProps) {
  return (
    <svg viewBox="0 0 300 300" role="img" aria-label="Illustration: a child sitting and reading a book aloud" className={className}>
      {/* floating letters */}
      <g fontFamily="'Noto Sans Devanagari', 'Baloo 2', sans-serif" fontWeight="700">
        <text x="54" y="70" fontSize="30" fill={ill.periwinkle}>अ</text>
        <text x="218" y="58" fontSize="26" fill={ill.pink}>क</text>
        <text x="236" y="128" fontSize="22" fill={ill.primary}>म</text>
      </g>
      <path d="M40 120 C30 112 30 100 40 96" fill="none" stroke={ill.sunshine} strokeWidth="4" strokeLinecap="round" />

      {/* crossed legs */}
      <ellipse cx="150" cy="262" rx="92" ry="26" fill={ill.periwinkle} />
      <ellipse cx="78" cy="268" rx="16" ry="9" fill={ill.skinChild} />
      <ellipse cx="222" cy="268" rx="16" ry="9" fill={ill.skinChild} />
      {/* back hair */}
      <circle cx="150" cy="92" r="46" fill={ill.hair} />
      {/* neck */}
      <rect x="138" y="132" width="24" height="24" rx="8" fill={ill.skinChildShade} />
      {/* shirt */}
      <path d="M92 262 C92 196 112 156 150 152 C188 156 208 196 208 262 Z" fill={ill.sunshine} />
      <path d="M134 154 L150 172 L166 154 Z" fill={ill.white} />
      {/* face */}
      <ellipse cx="150" cy="104" rx="36" ry="38" fill={ill.skinChild} />
      <path d="M114 100 C112 70 130 56 150 56 C170 56 188 70 186 100 C176 82 164 76 150 76 C136 76 124 82 114 100 Z" fill={ill.hair} />
      <path d="M180 66 C192 60 200 64 198 74 C190 72 186 70 180 66 Z" fill={ill.pink} />
      {/* eyes looking at book */}
      <g fill="none" stroke={ill.ink} strokeWidth="3.5" strokeLinecap="round">
        <path d="M132 108 Q138 112 144 108" />
        <path d="M156 108 Q162 112 168 108" />
      </g>
      <circle cx="126" cy="120" r="5" fill={ill.pink} opacity="0.6" />
      <circle cx="174" cy="120" r="5" fill={ill.pink} opacity="0.6" />
      <ellipse cx="150" cy="126" rx="6" ry="5" fill={ill.ink} />

      {/* book */}
      <path d="M78 196 L150 208 L222 196 L222 252 L150 264 L78 252 Z" fill={ill.primary} />
      <path d="M84 190 L150 202 L150 256 L84 244 Z" fill={ill.white} />
      <path d="M216 190 L150 202 L150 256 L216 244 Z" fill={ill.cream} />
      <g stroke={ill.muted} strokeWidth="2.5" strokeLinecap="round" opacity="0.55">
        <path d="M96 206 L138 213" />
        <path d="M96 218 L138 225" />
        <path d="M96 230 L128 235" />
        <path d="M162 213 L204 206" />
        <path d="M162 225 L204 218" />
        <path d="M162 237 L194 232" />
      </g>
      {/* hands */}
      <ellipse cx="80" cy="220" rx="10" ry="13" fill={ill.skinChild} />
      <ellipse cx="220" cy="220" rx="10" ry="13" fill={ill.skinChild} />
      {/* voice waves */}
      <g fill="none" stroke={ill.primary} strokeWidth="4" strokeLinecap="round">
        <path d="M194 116 Q204 126 194 136" />
        <path d="M206 108 Q222 126 206 144" />
      </g>
    </svg>
  );
}
