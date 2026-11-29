import { useState, type ReactNode } from "react";
import tokens from "@contracts/design-tokens.json";
import { Blob, Doodle, FloatingBadge, Owl, WavyUnderline } from "@/components/decor";
import { ChildReading, HeroMotherChild } from "@/assets/illustrations";
import { PhotoCard } from "./PhotoCard";
import { Marquee, ZigZagEdge } from "./Marquee";
import { CountUp, Parallax, Reveal, ScrollProgress, Stagger, StaggerItem, WordsRise } from "./motion";
import { EASE, useScrolled } from "./motionUtils";
import { motion, useReducedMotion } from "framer-motion";

const GITHUB_URL = "https://github.com/ShivVk18/padho-bolo";
/** "Try the demo" → smart entry into the app (consent → setup → home). */
const DEMO_URL = `${import.meta.env.BASE_URL}start`;
/** Set to a real video URL when one exists; until then "Watch" opens the scripted demo (no backend needed). */
const VIDEO_LINK: string | null = null;
const VIDEO_URL = VIDEO_LINK ?? `${import.meta.env.BASE_URL}home?demo=1`;

const c = tokens.color;
const headingFont = { fontFamily: tokens.font.heading };

/** Shared focus ring (visible on keyboard focus only). */
const focusRing =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#1E1B2E]";
const focusRingDark =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#FAD565]";

const btnMotion =
  "transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]";
const primaryBtn = `group inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-7 py-3 text-base font-bold text-[#1F1300] shadow-[0_10px_30px_-8px_rgba(217,119,6,0.55)] hover:bg-[#D97706] hover:shadow-[0_16px_36px_-10px_rgba(217,119,6,0.7)] ${btnMotion} ${focusRing}`;
const secondaryBtn = `group inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-[#1E1B2E]/15 bg-white/70 px-7 py-3 text-base font-bold text-[#1E1B2E] backdrop-blur hover:border-[#1E1B2E]/40 hover:bg-white ${btnMotion} ${focusRing}`;
const darkBtn = `group inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#1E1B2E] px-7 py-3 text-base font-bold text-white shadow-[0_12px_30px_-10px_rgba(30,27,46,0.6)] hover:bg-[#35304D] ${btnMotion} ${focusRing}`;
const card =
  "rounded-[24px] border border-[#1E1B2E]/[0.06] bg-white p-6 shadow-[0_1px_2px_rgba(30,27,46,0.04),0_8px_24px_rgba(30,27,46,0.06)] transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:shadow-[0_2px_4px_rgba(30,27,46,0.04),0_22px_44px_-12px_rgba(30,27,46,0.16)]";
const h2Class = "text-balance text-[2rem] font-extrabold leading-[1.08] tracking-[-0.02em] sm:text-[2.75rem]";
const leadClass = "text-pretty text-lg leading-relaxed text-[#4A4760]";

function Icon({ children, bg }: { children: ReactNode; bg: string }) {
  return (
    <span
      aria-hidden="true"
      className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl"
      style={{ background: bg }}
    >
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke={c.ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </span>
  );
}

const icons = {
  tap: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 8.5 L16 12 L10 15.5 Z" fill={c.ink} />
    </>
  ),
  book: (
    <>
      <path d="M3 5.5 C6 4.5 9 4.5 12 6.5 C15 4.5 18 4.5 21 5.5 V19 C18 18 15 18 12 20 C9 18 6 18 3 19 Z" />
      <path d="M12 6.5 V20" />
    </>
  ),
  ear: (
    <>
      <path d="M7 10 a5 5 0 0 1 10 0 c0 3-3 4-3 7 a3 3 0 0 1-6 0" />
      <path d="M10 10 a2 2 0 0 1 4 0" />
    </>
  ),
  speaker: (
    <>
      <path d="M4 9.5 H8 L13 5.5 V18.5 L8 14.5 H4 Z" />
      <path d="M16.5 9 a4 4 0 0 1 0 6" />
      <path d="M19 6.5 a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11 a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17.5 V21" />
    </>
  ),
  chip: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <path d="M9 3 V6 M15 3 V6 M9 18 V21 M15 18 V21 M3 9 H6 M3 15 H6 M18 9 H21 M18 15 H21" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7 H20" />
      <path d="M9 7 V4.5 H15 V7" />
      <path d="M6.5 7 L7.5 20 H16.5 L17.5 7" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="14" r="4" />
      <path d="M11 11 L20 4 M17 6.5 L19.5 9" />
      <path d="M3 3 L21 21" />
    </>
  ),
};

const ALT = {
  hero: "A mother in a red saree smiles as her daughter reads from a phone, sitting on a charpai outside their home — एक माँ मुस्कुराते हुए अपनी बेटी को फ़ोन पर पढ़ते देख रही हैं",
  problem: "A girl frowns at a schoolbook while her mother looks on, unsure how to help — एक बच्ची किताब पढ़ने में अटक रही है और माँ सोच रही हैं कि कैसे मदद करें",
  whyVoice: "A smiling mother listens to her phone at home — एक माँ घर पर मुस्कुराते हुए फ़ोन पर बात सुन रही हैं",
  celebration: "A girl reads a book aloud to her mother and grandmother, who listen proudly — बच्ची माँ और दादी को किताब पढ़कर सुना रही है",
  community: "Mothers and children sit together on a mat in a bright classroom, learning on their phones with a volunteer — एक कक्षा में माँएँ और बच्चे स्वयंसेविका के साथ फ़ोन पर सीख रहे हैं",
};

const steps = [
  { title: "Parent taps", hi: "माँ बटन दबाती हैं", body: "One big button. The app speaks every instruction in simple Hindi — no reading needed.", icon: icons.tap, bg: c.sunshine,
    img: "step-1.webp", alt: "A mother's hand with bangles taps a big orange button on a phone — माँ फ़ोन पर बड़ा नारंगी बटन दबा रही हैं" },
  { title: "Child reads", hi: "बच्चा पढ़ता है", body: "A short, original, class-level Hindi story appears. The child reads it aloud.", icon: icons.book, bg: c.pink,
    img: "step-2.webp", alt: "A girl reads a story aloud from a phone — बच्ची फ़ोन पर कहानी ज़ोर से पढ़ रही है" },
  { title: "AI listens", hi: "AI सुनता है", body: "Open-source Whisper transcribes on your own server; code compares word by word.", icon: icons.ear, bg: c.periwinkle,
    img: "step-3.webp", alt: "Mother and daughter lean in over a phone on a small table, waiting for the result — माँ और बेटी फ़ोन पर नतीजे का इंतज़ार कर रही हैं" },
  { title: "App speaks", hi: "ऐप बोलकर बताता है", body: "Warm spoken feedback: words per minute, tricky words, and what to practise tomorrow.", icon: icons.speaker, bg: c.soft,
    img: "step-4.webp", alt: "The mother listens to the phone and smiles while her daughter claps — माँ फ़ोन पर सुनकर मुस्कुरा रही हैं और बेटी ताली बजा रही है" },
];

const stats = [
  { value: "45–60", unit: "wpm", label: "Class 2 reading target", note: "NIPUN Bharat goal; Class 3: ≥ 60 wpm with meaning" },
  { value: "35–54", unit: "CWPM", label: "Hindi oral reading benchmark", note: "Foundational Learning Study 2022 (average band)" },
  { value: "0", unit: "", label: "audio recordings stored", note: "Audio is deleted right after transcription" },
  { value: "100%", unit: "", label: "open-source models", note: "Whisper + optional local LLM via Ollama" },
];

const tech = [
  { title: "Whisper, open-source", body: "Speech recognition with faster-whisper. Swappable for an IndicWhisper Hindi model.", icon: icons.mic, bg: c.periwinkle },
  { title: "Local AI only", body: "Everything runs on your own machine or server. No third-party AI APIs.", icon: icons.chip, bg: c.sunshine },
  { title: "Audio deleted", body: "Children's voices are deleted immediately after transcription. Only text and scores remain.", icon: icons.trash, bg: c.pink },
  { title: "No keys needed", body: "Run docker compose up and it works — no accounts, API keys or paid services.", icon: icons.key, bg: c.soft },
];

const quotes = [
  { text: "मैं पढ़ नहीं पाती, पर अब ऐप मुझे बोलकर बताता है कि बिटिया ने कितना सही पढ़ा।", en: "I can't read, but now the app tells me out loud how well my daughter read.", who: "A mother, Class 2 parent" },
  { text: "Hearing the tricky words out loud tells the family exactly what to practise tonight.", en: "", who: "A community volunteer" },
  { text: "Short daily readings at home could complement what we do in school.", en: "", who: "A primary school teacher" },
];

/** Section 05 — what the app does (each one is built and tested). */
const features: { title: string; hi: string; body: string; emoji: string; bg: string }[] = [
  { title: "Live word highlighting", hi: "पढ़ते-पढ़ते शब्द चमकते हैं", body: "Words light up as the child reads, so everyone can follow along.", emoji: "✨", bg: c.sunshine },
  { title: "Words-per-minute score", hi: "शब्द प्रति मिनट", body: "Correct words per minute from plain, tested code — never from an AI model.", emoji: "⚡", bg: c.periwinkle },
  { title: "Word practice", hi: "कठिन शब्दों का अभ्यास", body: "Tricky words come back one at a time: listen, say it, get a big green tick.", emoji: "⭐", bg: c.pink },
  { title: "Levels", hi: "लेवल 1 से 5", body: "Three green readings in a row move the child up; stories grow with them.", emoji: "🪜", bg: c.sunshine },
  { title: "Reading health dashboard", hi: "पढ़ाई की सेहत", body: "A 0–100 health ring, trends against the class target, and two spoken next steps.", emoji: "📈", bg: c.periwinkle },
  { title: "Works when the server is down", hi: "सर्वर न हो तब भी", body: "Falls back to the browser's own speech recognition and syncs the reading later.", emoji: "💻", bg: c.pink },
];

const navLinks = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#impact", label: "Impact" },
  { href: "#privacy", label: "Privacy" },
];


const ribbonTop = [
  "पढ़ो बोलो — the child reads, the app speaks",
  "Built for parents who can't read",
  "बच्चे की आवाज़ कभी सहेजी नहीं जाती",
  "100% open-source models",
  "Class 1–3 Hindi",
  "No API keys · runs on your own server",
  "हर दिन बस दो मिनट",
];

const ribbonWords = ["बाज़ार", "बारिश", "रेलगाड़ी", "खेत", "त्योहार", "स्कूल", "गाय", "खिड़की", "क्षमा", "श्रम"];

function Eyebrow({ n, children, dark = false }: { n: string; children: ReactNode; dark?: boolean }) {
  return (
    <p className={`mb-4 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.22em] ${dark ? "text-[#C9C6D9]" : "text-[#6B6880]"}`}>
      <span aria-hidden="true" className="h-px w-8 bg-current opacity-60" />
      <span>
        <span className="tabular-nums">{n}</span> — {children}
      </span>
    </p>
  );
}

function Arrow() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="transition-transform duration-300 group-hover:translate-x-1"
    >
      <path d="M5 12 H19 M13 6 L19 12 L13 18" />
    </svg>
  );
}

/** Public landing page ("/about") for judges, NGOs and the live link. */
export default function Landing() {
  const scrolled = useScrolled(40);
  const [menuOpen, setMenuOpen] = useState(false);
  const reduce = useReducedMotion();

  return (
    <div
      className="paper-grain min-h-screen overflow-x-clip bg-[#FBF6EF] text-left text-[#1E1B2E] antialiased"
      style={{ ...headingFont, fontSize: 16, lineHeight: 1.6 }}
    >
      <ScrollProgress />
      <a
        href="#main"
        className={`sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 ${focusRing}`}
      >
        Skip to content
      </a>

      {/* ---------- Top ribbon: scrolling marquee with zig-zag edge ---------- */}
      <Marquee
        label="Padho Bolo highlights"
        items={ribbonTop}
        bg={c.ink}
        fg="#F3F1FA"
        accent={c.sunshine}
        speed={45}
        className="relative z-30"
      />

      {/* ---------- Nav (sticky, frosted once scrolled) ---------- */}
      <header
        className={`sticky top-0 z-50 -mt-[14px] transition-[background-color,box-shadow,backdrop-filter] duration-500 ${
          scrolled
            ? "bg-[#FBF6EF]/80 shadow-[0_1px_0_rgba(30,27,46,0.08),0_10px_30px_-18px_rgba(30,27,46,0.25)] backdrop-blur-xl"
            : "bg-transparent"
        }`}
      >
        <nav
          aria-label="Main"
          className={`mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 transition-[padding] duration-500 sm:px-6 ${
            scrolled ? "py-2.5" : "pb-4 pt-7"
          }`}
        >
          <a href="#top" className={`flex items-center gap-2 rounded-full ${focusRing}`} aria-label="पढ़ो बोलो / Padho Bolo — home">
            <Owl mood="idle" size={44} />
            <span className="whitespace-nowrap text-lg font-bold leading-tight tracking-tight sm:text-xl" aria-hidden="true">
              पढ़ो बोलो <span className="hidden font-semibold text-[#6B6880] min-[400px]:inline">/ Padho Bolo</span>
            </span>
          </a>
          <ul className="hidden items-center gap-1 rounded-full border border-[#1E1B2E]/[0.07] bg-white/60 p-1 backdrop-blur md:flex">
            {[...navLinks, { href: GITHUB_URL, label: "GitHub" }].map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  className={`relative block rounded-full px-4 py-2 text-[15px] font-semibold text-[#4A4760] transition-colors duration-300 hover:bg-white hover:text-[#1E1B2E] ${focusRing}`}
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="flex shrink-0 items-center gap-2">
            <a href={DEMO_URL} className={`${primaryBtn} !min-h-[44px] shrink-0 !px-5 !text-sm sm:!min-h-[52px] sm:!px-7 sm:!text-base`}>
              Try the demo
            </a>
            <button
              type="button"
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#1E1B2E]/15 bg-white/80 md:hidden ${focusRing}`}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="landing-menu"
              onClick={() => setMenuOpen((o) => !o)}
              data-testid="landing-menu-button"
            >
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </nav>
        {menuOpen && (
          <div id="landing-menu" className="mx-4 mb-3 rounded-[24px] border border-[#1E1B2E]/10 bg-white p-2 shadow-[0_16px_40px_rgba(30,27,46,0.16)] md:hidden">
            <ul className="flex flex-col">
              {[...navLinks, { href: GITHUB_URL, label: "GitHub" }].map((l) => (
                <li key={l.href}>
                  <a
                    href={l.href}
                    onClick={() => setMenuOpen(false)}
                    className={`flex min-h-12 items-center rounded-2xl px-4 text-base font-semibold text-[#1E1B2E] hover:bg-[#FBF6EF] ${focusRing}`}
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </header>

      <main id="main">
        {/* ---------- Hero ---------- */}
        <section id="top" aria-labelledby="hero-title" className="relative">
          <Parallax className="pointer-events-none absolute -left-28 -top-20 w-80 sm:w-[30rem]" distance={30}>
            <Blob color={c.pink} variant={1} className="w-full opacity-50" />
          </Parallax>
          <Parallax className="pointer-events-none absolute -right-28 bottom-0 w-80 sm:w-[30rem]" distance={50}>
            <Blob color={c.sunshine} variant={2} className="w-full opacity-45" />
          </Parallax>
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-10 sm:px-6 md:grid-cols-[1.05fr_1fr] md:pt-16">
            <div>
              <Reveal>
                <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#1E1B2E]/[0.07] bg-white/80 px-4 py-1.5 text-sm font-bold shadow-[0_8px_24px_rgba(30,27,46,0.06)] backdrop-blur">
                  <Doodle type="sparkle" size={16} /> Voice-first Hindi reading coach
                </p>
              </Reveal>
              <h1
                id="hero-title"
                className="text-balance text-[2.5rem] font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-6xl md:text-[4.1rem]"
              >
                <WordsRise>
                  {["A reading coach that ", <WavyUnderline key="talks" color={c.primary}>talks</WavyUnderline>, " to parents who can't read"]}
                </WordsRise>
              </h1>
              <Reveal delay={0.55}>
                <p className={`mt-6 max-w-xl ${leadClass}`}>
                  Padho Bolo listens to a Class 1–3 child read a short Hindi story, checks every word, and then{" "}
                  <strong className="text-[#1E1B2E]">speaks</strong> the result to the parent in simple Hindi — so a mother who cannot
                  read the screen can still help her child every day.
                </p>
              </Reveal>
              <Reveal delay={0.7}>
                <div className="mt-9 flex flex-wrap gap-3">
                  <a href={DEMO_URL} className={primaryBtn}>
                    Try the demo
                    <Arrow />
                  </a>
                  <a href={VIDEO_URL} className={secondaryBtn}>
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#1E1B2E] text-white transition-transform duration-300 group-hover:scale-110">
                      <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                        <path d="M8 5.5 L19 12 L8 18.5 Z" />
                      </svg>
                    </span>
                    Watch 2-min video
                  </a>
                </div>
              </Reveal>
              <Reveal delay={0.85}>
                <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-[#6B6880]">
                  {["No sign-up", "Android + Chrome", "Open source, MIT"].map((t) => (
                    <li key={t} className="flex items-center gap-2">
                      <span aria-hidden="true" className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#DCFCE7] text-[11px] text-[#166534]">
                        ✓
                      </span>
                      {t}
                    </li>
                  ))}
                </ul>
              </Reveal>
            </div>

            <motion.div
              initial={reduce ? false : { opacity: 0, scale: 0.94, rotate: -2 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ duration: 1.2, ease: EASE, delay: 0.25 }}
            >
              <Parallax distance={24}>
                <PhotoCard
                  src="hero.webp"
                  alt={ALT.hero}
                  width={1200}
                  height={670}
                  tone="yellow"
                  tilt={-4}
                  priority
                  className="mx-auto w-full max-w-[560px]"
                  imgClassName="aspect-[4/3]"
                  fallback={<HeroMotherChild className="block aspect-[4/3] w-full" />}
                >
                  <Doodle type="star" size={34} className="absolute -left-3 -top-4" />
                  <Doodle type="heart" size={28} className="absolute -right-2 -top-5" />
                  <Doodle type="squiggle" size={44} className="absolute -bottom-6 left-10" />
                  <Doodle type="arrow" size={40} className="absolute -left-12 bottom-16 hidden sm:block" />
                  <FloatingBadge color={c.card} delay={0} className="absolute -left-2 top-1/3 text-sm sm:-left-8">
                    <span aria-hidden="true">📈</span> +12 words
                  </FloatingBadge>
                  <FloatingBadge color={c.sunshine} delay={0.6} className="absolute -right-2 top-6 text-sm sm:-right-6">
                    42 WPM
                  </FloatingBadge>
                  <FloatingBadge color={c.pink} delay={1.2} className="absolute -bottom-4 right-6 text-sm">
                    हिंदी
                  </FloatingBadge>
                </PhotoCard>
              </Parallax>
            </motion.div>
          </div>
        </section>

        {/* ---------- Tilted word ribbon ---------- */}
        <div className="relative z-10 -my-2 overflow-hidden py-8">
          <div className="-mx-6 -rotate-[1.6deg]">
            <Marquee
              label="Words children practise"
              items={ribbonWords.map((w) => (
                <span key={w} lang="hi" className="text-lg">
                  {w}
                </span>
              ))}
              bg={c.primary}
              fg={c.onPrimary}
              accent={c.ink}
              speed={32}
              reverse
              edges="both"
            />
          </div>
        </div>

        {/* ---------- Problem ---------- */}
        <section aria-labelledby="problem-title" className="relative py-20">
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 sm:px-6 md:grid-cols-2">
            <Reveal className="md:order-2">
              <Eyebrow n="01">The problem</Eyebrow>
              <h2 id="problem-title" className={h2Class}>
                She wants to help. She <WavyUnderline color={c.pink}>can't tell</WavyUnderline> if it was right.
              </h2>
              <p className={`mt-5 ${leadClass}`}>
                Millions of parents of Class 1–3 children never had the chance to learn to read well themselves. Teachers check
                oral reading fluency with a stopwatch and paper; at home there is no one to say whether the child read correctly.
              </p>
            </Reveal>
            <Reveal className="md:order-1" delay={0.1}>
              <PhotoCard src="problem.webp" alt={ALT.problem} width={1200} height={670} tone="pink" tilt={3} className="mx-auto w-full max-w-[520px]">
                <Doodle type="sparkle" size={30} className="absolute -right-3 -top-4" />
                <FloatingBadge color={c.card} delay={0.4} className="absolute -bottom-4 left-4 text-sm">
                  <span aria-hidden="true">🤔</span> सही पढ़ा?
                </FloatingBadge>
              </PhotoCard>
            </Reveal>
          </div>
        </section>

        {/* ---------- Stats ---------- */}
        <section id="impact" aria-labelledby="impact-title" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <Reveal>
            <Eyebrow n="02">Why it matters</Eyebrow>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <h2 id="impact-title" className={`${h2Class} max-w-xl`}>
                Why reading fluency matters
              </h2>
              <p className="max-w-md text-[#4A4760]">
                National goals give context for what Padho Bolo measures — correct words per minute. They are benchmarks, not claims
                about this prototype.
              </p>
            </div>
          </Reveal>
          <Stagger className="mt-10 grid overflow-hidden rounded-[28px] border border-[#1E1B2E]/[0.07] bg-white shadow-[0_8px_24px_rgba(30,27,46,0.06)] sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((s, i) => (
              <StaggerItem
                key={s.label}
                className={`relative p-7 ${i > 0 ? "border-t border-[#1E1B2E]/[0.07] sm:border-t-0" : ""} ${
                  i % 2 === 1 ? "sm:border-l sm:border-[#1E1B2E]/[0.07]" : ""
                } ${i === 2 ? "sm:border-t sm:border-[#1E1B2E]/[0.07] lg:border-l lg:border-t-0" : ""} ${
                  i === 3 ? "sm:border-t lg:border-t-0" : ""
                }`}
              >
                <p className="text-5xl font-extrabold leading-none tracking-[-0.03em]">
                  <CountUp value={s.value} />
                  {s.unit && <span className="ml-1.5 text-lg font-bold tracking-normal text-[#6B6880]">{s.unit}</span>}
                </p>
                <p className="mt-4 font-bold">{s.label}</p>
                <p className="mt-1 text-sm text-[#6B6880]">
                  <span className="sr-only">Source: </span>
                  {s.note}
                </p>
              </StaggerItem>
            ))}
          </Stagger>
        </section>

        {/* ---------- How it works ---------- */}
        <section id="how-it-works" aria-labelledby="how-title" className="relative mt-16">
          <ZigZagEdge color={c.soft} direction="up" />
          <div className="bg-[#F7EFE4] py-20">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <Reveal>
                <Eyebrow n="03">How it works</Eyebrow>
                <h2 id="how-title" className={h2Class}>
                  How it works
                </h2>
                <p className={`mt-3 ${leadClass}`}>One flow, four steps, about two minutes a day.</p>
              </Reveal>
              <Stagger as="ol" className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {steps.map((s, i) => (
                  <StaggerItem key={s.title} className={`${card} group !p-4`}>
                    <div className="relative mb-5">
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[20px] transition-[rotate] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] [rotate:var(--tilt)] group-hover:[rotate:calc(var(--tilt)*2)]"
                        style={{ background: s.bg === c.soft ? c.sunshine : s.bg, ["--tilt" as string]: `${i % 2 ? 2 : -2}deg` }}
                      />
                      <div className="relative overflow-hidden rounded-[18px] border-4 border-white">
                        <img
                          src={`${import.meta.env.BASE_URL}images/${s.img}`}
                          alt={s.alt}
                          width={800}
                          height={445}
                          loading="lazy"
                          decoding="async"
                          className="block aspect-[16/10] w-full object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.06]"
                        />
                      </div>
                      <span className="absolute -bottom-4 left-3">
                        <Icon bg={s.bg}>{s.icon}</Icon>
                      </span>
                      <span aria-hidden="true" className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-extrabold tabular-nums backdrop-blur">
                        0{i + 1}
                      </span>
                    </div>
                    <h3 className="mt-6 text-xl font-bold tracking-tight">
                      <span className="sr-only">{i + 1}. </span>
                      {s.title}
                    </h3>
                    <p className="font-semibold text-[#4A4760]" lang="hi">
                      {s.hi}
                    </p>
                    <p className="mt-2 text-[#4A4760]">{s.body}</p>
                  </StaggerItem>
                ))}
              </Stagger>
            </div>
          </div>
          <ZigZagEdge color={c.soft} direction="down" />
        </section>

        {/* ---------- Why voice ---------- */}
        <section aria-labelledby="voice-title" className="relative py-24">
          <Parallax className="pointer-events-none absolute -left-24 top-10 w-80" distance={40}>
            <Blob color={c.periwinkle} variant={3} className="w-full opacity-20" />
          </Parallax>
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 sm:px-6 md:grid-cols-2">
            <Reveal>
              <PhotoCard
                src="why-voice.webp"
                alt={ALT.whyVoice}
                width={1200}
                height={670}
                tone="periwinkle"
                tilt={-3}
                className="mx-auto w-full max-w-[520px]"
                fallback={<ChildReading className="block h-auto w-full bg-white p-6" />}
              >
                <Doodle type="sparkle" size={30} className="absolute -right-3 -top-4" />
                <Doodle type="heart" size={26} className="absolute -bottom-4 left-8" />
                <FloatingBadge color={c.sunshine} delay={0.3} className="absolute -right-2 bottom-6 text-sm">
                  <span aria-hidden="true">🔊</span> “आज 42 शब्द!”
                </FloatingBadge>
              </PhotoCard>
            </Reveal>
            <div>
              <Reveal>
                <Eyebrow n="04">Why voice</Eyebrow>
                <h2 id="voice-title" className={h2Class}>
                  Why <WavyUnderline color={c.periwinkle}>voice</WavyUnderline> first?
                </h2>
              </Reveal>
              <Stagger className="mt-8 space-y-6">
                {[
                  { t: "The parent may not read", b: "Every instruction and every result is spoken in simple Hindi. Icons and colours support; text is never the only signal." },
                  { t: "Existing tools serve schools", b: "Great AI reading assessments exist for teachers and states. Padho Bolo is built for the parent at home." },
                  { t: "Feedback she can act on", b: "\"आज 42 शब्द प्रति मिनट — कल से 5 ज़्यादा।\" Clear numbers, tricky words and tomorrow's practice." },
                ].map((p) => (
                  <StaggerItem key={p.t} className="flex gap-4">
                    <span aria-hidden="true" className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F59E0B] font-bold text-[#1F1300] shadow-[0_6px_16px_-6px_rgba(217,119,6,0.6)]">
                      ✓
                    </span>
                    <div>
                      <h3 className="text-lg font-bold tracking-tight">{p.t}</h3>
                      <p className="text-[#4A4760]">{p.b}</p>
                    </div>
                  </StaggerItem>
                ))}
              </Stagger>
            </div>
          </div>
        </section>

        {/* ---------- Features ---------- */}
        <section id="features" aria-labelledby="features-title" className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
          <Reveal>
            <Eyebrow n="05">What it does</Eyebrow>
            <h2 id="features-title" className={`${h2Class} max-w-2xl`}>
              Everything a parent needs, <WavyUnderline>said out loud</WavyUnderline>.
            </h2>
          </Reveal>
          <Stagger className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <StaggerItem key={f.title}>
                <div className={`${card} h-full`}>
                  <span aria-hidden="true" className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl text-2xl" style={{ background: f.bg }}>
                    {f.emoji}
                  </span>
                  <h3 className="text-xl font-bold">{f.title}</h3>
                  <p className="mt-0.5 text-sm font-semibold text-[#6B6880]" lang="hi">
                    {f.hi}
                  </p>
                  <p className="mt-2 text-[#4A4760]">{f.body}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </section>

        {/* ---------- Privacy & tech (dark, zig-zag edges) ---------- */}
        <section id="privacy" aria-labelledby="privacy-title" className="relative">
          <ZigZagEdge color={c.ink} direction="up" />
          <div className="relative overflow-hidden bg-[#1E1B2E] py-20 text-[#F3F1FA]">
            <Blob color={c.periwinkle} variant={2} className="pointer-events-none absolute -right-24 -top-24 w-96 opacity-[0.12]" />
            <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
              <Reveal>
                <Eyebrow n="06" dark>
                  Privacy &amp; tech
                </Eyebrow>
                <h2 id="privacy-title" className={`${h2Class} max-w-2xl text-white`}>
                  Private by design, open by default
                </h2>
                <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#C9C6D9]">
                  Scores are computed by deterministic, tested code — never by an AI model. An optional local LLM only helps with
                  the wording of feedback.
                </p>
              </Reveal>
              <Stagger className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {tech.map((t) => (
                  <StaggerItem
                    key={t.title}
                    className="rounded-[24px] border border-white/10 bg-white/[0.04] p-6 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:border-white/20 hover:bg-white/[0.07]"
                  >
                    <Icon bg={t.bg}>{t.icon}</Icon>
                    <h3 className="text-xl font-bold tracking-tight text-white">{t.title}</h3>
                    <p className="mt-2 text-[#C9C6D9]">{t.body}</p>
                  </StaggerItem>
                ))}
              </Stagger>
            </div>
          </div>
          <ZigZagEdge color={c.ink} direction="down" />
        </section>

        {/* ---------- Families & community ---------- */}
        <section aria-labelledby="community-title" className="relative py-24">
          <Parallax className="pointer-events-none absolute -right-24 top-0 w-80" distance={40}>
            <Blob color={c.sunshine} variant={1} className="w-full opacity-40" />
          </Parallax>
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 sm:px-6 md:grid-cols-2">
            <div>
              <Reveal>
                <Eyebrow n="07">What's next</Eyebrow>
                <h2 id="community-title" className={h2Class}>
                  Small wins the whole <WavyUnderline color={c.primary}>family</WavyUnderline> can hear
                </h2>
                <p className={`mt-5 ${leadClass}`}>
                  A daily two-minute reading turns into a moment to celebrate at home. Next on our roadmap: helping community groups
                  and NGOs run reading circles, with an opt-in dashboard and consent-based sync.
                </p>
              </Reveal>
              <Reveal delay={0.15}>
                <PhotoCard src="celebration.webp" alt={ALT.celebration} width={1200} height={670} tone="pink" tilt={-2} className="mt-10 w-full max-w-[420px]">
                  <FloatingBadge color={c.card} delay={0.5} className="absolute -right-3 -top-4 text-sm">
                    <span aria-hidden="true">⭐</span> नया रिकॉर्ड
                  </FloatingBadge>
                </PhotoCard>
              </Reveal>
            </div>
            <Reveal delay={0.1}>
              <PhotoCard src="community.webp" alt={ALT.community} width={1200} height={670} tone="periwinkle" tilt={3} className="mx-auto w-full max-w-[540px]">
                <Doodle type="star" size={32} className="absolute -left-3 -top-4" />
                <Doodle type="squiggle" size={44} className="absolute -bottom-6 right-12" />
                <FloatingBadge color={c.sunshine} delay={0.9} className="absolute -left-3 bottom-8 text-sm">
                  Roadmap
                </FloatingBadge>
              </PhotoCard>
            </Reveal>
          </div>
        </section>

        {/* ---------- Quotes ---------- */}
        <section aria-labelledby="quotes-title" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Eyebrow n="08">Voices</Eyebrow>
              <h2 id="quotes-title" className={h2Class}>
                What we hope to hear
              </h2>
            </div>
            <p className="rounded-full bg-[#FEF3C7] px-4 py-1.5 text-sm font-bold">Illustrative — pilot feedback coming soon</p>
          </Reveal>
          <Stagger className="mt-10 grid gap-5 md:grid-cols-3">
            {quotes.map((q) => (
              <StaggerItem key={q.who} className={`${card} relative !p-7`}>
                <span aria-hidden="true" className="absolute right-6 top-3 font-serif text-7xl leading-none text-[#F59E0B]/25">
                  “
                </span>
                <p className="mb-4 inline-block rounded-full bg-[#F7EFE4] px-3 py-0.5 text-xs font-bold uppercase tracking-[0.14em] text-[#4A4760]">
                  Illustrative
                </p>
                <blockquote>
                  <p className="text-lg font-semibold leading-snug" lang={/[ऀ-ॿ]/.test(q.text) ? "hi" : "en"}>
                    “{q.text}”
                  </p>
                  {q.en && <p className="mt-2 text-sm text-[#6B6880]">({q.en})</p>}
                </blockquote>
                <p className="mt-5 border-t border-[#1E1B2E]/[0.07] pt-4 text-sm font-bold text-[#4A4760]">
                  — {q.who} (illustrative, not a real quote)
                </p>
              </StaggerItem>
            ))}
          </Stagger>
        </section>

        {/* ---------- CTA band ---------- */}
        <section aria-labelledby="cta-title" className="px-4 pb-20 pt-6 sm:px-6">
          <Reveal className="relative mx-auto max-w-6xl">
            <div className="relative flex flex-col items-center gap-6 overflow-hidden rounded-[36px] bg-[#FAD565] px-6 py-14 text-center shadow-[0_30px_60px_-30px_rgba(217,119,6,0.55)] sm:flex-row sm:px-12 sm:text-left">
              <Blob color={c.primary} variant={3} className="pointer-events-none absolute -right-16 -top-20 w-72 opacity-30" />
              <Doodle type="sparkle" size={26} className="absolute left-8 top-6" />
              <Owl mood="happy" size={130} />
              <div className="relative flex-1">
                <h2 id="cta-title" className="text-balance text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">
                  Hear it for yourself
                </h2>
                <p className="mt-2 text-lg text-[#1E1B2E]">Open the web app in Chrome on any laptop, tablet or phone — no API keys, nothing to install.</p>
              </div>
              <a href={DEMO_URL} className={`${darkBtn} relative`}>
                Try the demo
                <Arrow />
              </a>
            </div>
          </Reveal>
        </section>
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="relative bg-[#1E1B2E] text-[#F3F1FA]">
        <ZigZagEdge color={c.ink} direction="up" className="absolute -top-[13px] left-0" />
        <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-8 pt-16 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="flex items-center gap-2 text-xl font-bold">
              <Owl mood="idle" size={40} /> पढ़ो बोलो / Padho Bolo
            </p>
            <p className="mt-3 max-w-sm text-[#C9C6D9]">A voice-first Hindi reading coach for parents. Open source, MIT licensed.</p>
          </div>
          <nav aria-label="Footer">
            <h2 className="text-xs font-bold uppercase tracking-[0.22em] text-[#C9C6D9]">Explore</h2>
            <ul className="mt-4 space-y-2.5">
              {navLinks.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className={`rounded text-[#E6E3F2] transition-colors hover:text-[#FAD565] ${focusRingDark}`}>
                    {l.label}
                  </a>
                </li>
              ))}
              <li>
                <a href={DEMO_URL} className={`rounded text-[#E6E3F2] transition-colors hover:text-[#FAD565] ${focusRingDark}`}>
                  Try the demo
                </a>
              </li>
            </ul>
          </nav>
          <div>
            <h2 className="text-xs font-bold uppercase tracking-[0.22em] text-[#C9C6D9]">Project</h2>
            <ul className="mt-4 space-y-2.5 text-[#E6E3F2]">
              <li>
                <a href={GITHUB_URL} className={`rounded transition-colors hover:text-[#FAD565] ${focusRingDark}`}>
                  Source code on GitHub
                </a>
              </li>
              <li>
                <a href={`${GITHUB_URL}/blob/main/contracts/scoring-spec.md`} className={`rounded transition-colors hover:text-[#FAD565] ${focusRingDark}`}>
                  How scoring works
                </a>
              </li>
              <li className="text-[#C9C6D9]">Built by the Padho Bolo team</li>
            </ul>
          </div>
        </div>
        <p aria-hidden="true" className="text-outline select-none overflow-hidden whitespace-nowrap px-4 text-center text-[22vw] font-extrabold leading-[0.9] tracking-[-0.04em] sm:text-[17vw] lg:text-[13rem]">
          पढ़ो बोलो
        </p>
        <p className="border-t border-white/10 px-4 py-5 text-center text-sm text-[#C9C6D9]">
          Statistics cited are public benchmarks for context. Images are AI-generated and illustrative.
        </p>
      </footer>
    </div>
  );
}
