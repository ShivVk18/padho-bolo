/** Small owl logo (decorative; the button around it carries the label). */
export function OwlLogo({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
      <ellipse cx="32" cy="36" rx="22" ry="24" fill="#8E9BFF" />
      <path d="M14 18 L20 26 L26 16 Z M50 18 L44 26 L38 16 Z" fill="#6B78E5" />
      <ellipse cx="32" cy="44" rx="13" ry="13" fill="#F7EFE4" />
      <circle cx="23" cy="30" r="8" fill="#fff" />
      <circle cx="41" cy="30" r="8" fill="#fff" />
      <circle cx="24" cy="30" r="4" fill="#1E1B2E" />
      <circle cx="40" cy="30" r="4" fill="#1E1B2E" />
      <path d="M29 36 L35 36 L32 41 Z" fill="#F59E0B" />
    </svg>
  );
}

export function BackArrow({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 12H5M11 5l-7 7 7 7" />
    </svg>
  );
}
