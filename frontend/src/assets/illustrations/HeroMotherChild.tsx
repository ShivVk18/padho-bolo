import { ill } from "./colors";

export interface IllustrationProps {
  className?: string;
}

/** Original flat illustration: a mother in a saree with her arm around her child, who reads aloud to a phone. */
export function HeroMotherChild({ className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 400 400"
      role="img"
      aria-label="Illustration: a mother in a saree with her child, who is reading aloud to a phone"
      className={className}
    >
      {/* ---------- Mother ---------- */}
      {/* bun + back hair */}
      <circle cx="122" cy="104" r="24" fill={ill.hair} />
      <ellipse cx="166" cy="124" rx="52" ry="58" fill={ill.hair} />
      {/* neck */}
      <rect x="152" y="160" width="28" height="40" rx="10" fill={ill.skinMotherShade} />
      {/* torso / saree */}
      <path d="M86 400 C84 280 112 206 166 198 C220 206 250 280 250 400 Z" fill={ill.primary} />
      {/* blouse sleeve (right) */}
      <path d="M206 210 C232 220 246 246 248 276 L222 282 C220 256 212 236 200 224 Z" fill={ill.periwinkle} />
      {/* pallu drape across chest */}
      <path d="M112 226 C130 206 150 200 160 202 L252 352 L232 384 Z" fill={ill.sareeDeep} />
      <path d="M120 218 L240 372" stroke={ill.pink} strokeWidth="7" strokeLinecap="round" />
      <g fill={ill.sunshine}>
        <circle cx="150" cy="248" r="4" />
        <circle cx="178" cy="286" r="4" />
        <circle cx="206" cy="324" r="4" />
        <circle cx="164" cy="300" r="3" />
        <circle cx="192" cy="262" r="3" />
      </g>
      {/* necklace */}
      <path d="M150 196 Q166 214 182 196" fill="none" stroke={ill.sunshine} strokeWidth="4" strokeLinecap="round" />
      {/* face */}
      <ellipse cx="166" cy="130" rx="38" ry="44" fill={ill.skinMother} />
      {/* front hair with centre parting */}
      <path d="M126 128 C124 92 142 76 166 76 C190 76 208 92 206 128 C198 106 184 96 166 94 C148 96 134 106 126 128 Z" fill={ill.hair} />
      <path d="M166 78 L166 94" stroke={ill.bindi} strokeWidth="3" strokeLinecap="round" />
      {/* bindi */}
      <circle cx="166" cy="108" r="3.5" fill={ill.bindi} />
      {/* eyes (smiling) */}
      <g fill="none" stroke={ill.ink} strokeWidth="3.5" strokeLinecap="round">
        <path d="M146 128 Q152 123 158 128" />
        <path d="M174 128 Q180 123 186 128" />
      </g>
      <circle cx="144" cy="142" r="6" fill={ill.pink} opacity="0.6" />
      <circle cx="188" cy="142" r="6" fill={ill.pink} opacity="0.6" />
      {/* nose + smile */}
      <path d="M166 132 L163 142 L168 143" fill="none" stroke={ill.skinMotherShade} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M154 152 Q166 162 178 152" fill="none" stroke={ill.ink} strokeWidth="3.5" strokeLinecap="round" />
      {/* earrings */}
      <circle cx="128" cy="146" r="5" fill={ill.sunshine} />
      <circle cx="204" cy="146" r="5" fill={ill.sunshine} />

      {/* ---------- Child ---------- */}
      {/* braids */}
      <path d="M252 214 C240 236 242 262 250 278" stroke={ill.hair} strokeWidth="14" strokeLinecap="round" fill="none" />
      <path d="M332 214 C344 236 342 262 334 278" stroke={ill.hair} strokeWidth="14" strokeLinecap="round" fill="none" />
      <circle cx="250" cy="282" r="7" fill={ill.pink} />
      <circle cx="334" cy="282" r="7" fill={ill.pink} />
      {/* back hair */}
      <circle cx="292" cy="206" r="40" fill={ill.hair} />
      {/* neck */}
      <rect x="280" y="244" width="24" height="26" rx="8" fill={ill.skinChildShade} />
      {/* uniform shirt */}
      <path d="M232 400 C234 310 254 266 292 262 C330 266 350 310 352 400 Z" fill={ill.periwinkle} />
      <path d="M272 264 L292 290 L312 264 Z" fill={ill.white} />
      <path d="M288 284 L296 284 L300 320 L292 330 L284 320 Z" fill={ill.primary} />
      {/* face */}
      <ellipse cx="292" cy="216" rx="31" ry="34" fill={ill.skinChild} />
      <path d="M260 210 C258 184 274 172 292 172 C310 172 326 184 324 210 C316 194 304 188 292 188 C280 188 268 194 260 210 Z" fill={ill.hair} />
      {/* eyes looking down at phone */}
      <ellipse cx="280" cy="216" rx="3.5" ry="4" fill={ill.ink} />
      <ellipse cx="304" cy="216" rx="3.5" ry="4" fill={ill.ink} />
      <circle cx="270" cy="228" r="5" fill={ill.pink} opacity="0.6" />
      <circle cx="314" cy="228" r="5" fill={ill.pink} opacity="0.6" />
      {/* mouth open — reading aloud */}
      <ellipse cx="292" cy="234" rx="6" ry="5" fill={ill.ink} />
      <ellipse cx="292" cy="236" rx="3" ry="2" fill={ill.pink} />

      {/* mother's arm around the child */}
      <path d="M226 276 C240 300 252 312 262 318" stroke={ill.periwinkle} strokeWidth="26" strokeLinecap="round" fill="none" />
      <path d="M250 312 C258 318 266 320 272 318" stroke={ill.skinMother} strokeWidth="18" strokeLinecap="round" fill="none" />

      {/* phone */}
      <rect x="270" y="298" width="48" height="78" rx="10" fill={ill.ink} />
      <rect x="275" y="306" width="38" height="60" rx="5" fill={ill.cream} />
      <circle cx="294" cy="350" r="7" fill={ill.primary} />
      <g stroke={ill.periwinkle} strokeWidth="3" strokeLinecap="round">
        <path d="M282 318 L306 318" />
        <path d="M282 326 L300 326" />
        <path d="M282 334 L304 334" />
      </g>
      {/* child's hands on the phone */}
      <ellipse cx="268" cy="344" rx="9" ry="12" fill={ill.skinChild} />
      <ellipse cx="320" cy="344" rx="9" ry="12" fill={ill.skinChild} />

      {/* voice waves from the child */}
      <g fill="none" stroke={ill.primary} strokeWidth="4" strokeLinecap="round">
        <path d="M336 228 Q346 238 336 248" />
        <path d="M348 220 Q364 238 348 256" />
      </g>
    </svg>
  );
}
