// Constants shared by the landing page (Server Component) and its client islands.
export const GITHUB_URL = "https://github.com/ShivVk18/padho-bolo";
/** "Try the demo" → smart entry into the app (consent → setup → home). */
export const DEMO_URL = "/start";

/** Shared focus ring (visible on keyboard focus only). */
export const focusRing =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#1E1B2E]";
export const focusRingDark =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#FAD565]";

export const btnMotion =
  "transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]";
export const primaryBtn = `group inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-7 py-3 text-base font-bold text-[#1F1300] shadow-[0_10px_30px_-8px_rgba(217,119,6,0.55)] hover:bg-[#D97706] hover:shadow-[0_16px_36px_-10px_rgba(217,119,6,0.7)] ${btnMotion} ${focusRing}`;

export const navLinks = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#impact", label: "Impact" },
  { href: "#privacy", label: "Privacy" },
];
