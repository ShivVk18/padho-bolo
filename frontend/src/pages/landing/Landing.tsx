import type { ReactNode } from "react";
import tokens from "@contracts/design-tokens.json";
import { Blob, Doodle, FloatingBadge, Owl, WavyUnderline } from "@/components/decor";
import { ChildReading, HeroMotherChild } from "@/assets/illustrations";
import { PhotoCard } from "./PhotoCard";

const GITHUB_URL = "https://github.com/ShivVk18/padho-bolo";
const DEMO_URL = `${import.meta.env.BASE_URL}?demo=1`;
const VIDEO_URL = `${GITHUB_URL}#demo-video`;

const c = tokens.color;
const headingFont = { fontFamily: tokens.font.heading };

/** Shared focus ring (visible on keyboard focus only). */
const focusRing =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#1E1B2E]";
const focusRingDark =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#FAD565]";

const primaryBtn = `inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F59E0B] px-6 py-3 text-base font-bold text-[#1F1300] shadow-[0_8px_24px_rgba(30,27,46,0.12)] transition-colors hover:bg-[#D97706] ${focusRing}`;
const secondaryBtn = `inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border-2 border-[#1E1B2E] bg-white px-6 py-3 text-base font-bold text-[#1E1B2E] transition-colors hover:bg-[#F7EFE4] ${focusRing}`;
const darkBtn = `inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#1E1B2E] px-6 py-3 text-base font-bold text-white transition-colors hover:bg-[#35304D] ${focusRing}`;
const card = "rounded-[24px] bg-white p-6 shadow-[0_8px_24px_rgba(30,27,46,0.08)]";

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
  { text: "मैं पढ़ नहीं पाती, पर अब फ़ोन मुझे बताता है कि बिटिया ने कितना सही पढ़ा।", en: "I can't read, but now the phone tells me how well my daughter read.", who: "A mother, Class 2 parent" },
  { text: "Hearing the tricky words out loud tells the family exactly what to practise tonight.", en: "", who: "A community volunteer" },
  { text: "Short daily readings at home could complement what we do in school.", en: "", who: "A primary school teacher" },
];

const navLinks = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#impact", label: "Impact" },
  { href: "#privacy", label: "Privacy" },
];

/** Public landing page ("/about") for judges, NGOs and the live link. */
export default function Landing() {
  return (
    <div className="min-h-screen bg-[#FBF6EF] text-left text-[#1E1B2E]" style={{ ...headingFont, fontSize: 16, lineHeight: 1.6 }}>
      <a
        href="#main"
        className={`sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 ${focusRing}`}
      >
        Skip to content
      </a>

      {/* ---------- Nav ---------- */}
      <header className="relative z-20">
        <nav aria-label="Main" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <a href="#top" className={`flex items-center gap-2 rounded-full ${focusRing}`} aria-label="पढ़ो बोलो / Padho Bolo — home">
            <Owl mood="idle" size={44} />
            <span className="text-lg font-bold leading-tight sm:text-xl" aria-hidden="true">
              पढ़ो बोलो <span className="text-[#6B6880]">/ Padho Bolo</span>
            </span>
          </a>
          <ul className="hidden items-center gap-1 md:flex">
            {navLinks.map((l) => (
              <li key={l.href}>
                <a href={l.href} className={`rounded-full px-3 py-2 font-semibold hover:bg-[#F7EFE4] ${focusRing}`}>
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <a href={GITHUB_URL} className={`rounded-full px-3 py-2 font-semibold hover:bg-[#F7EFE4] ${focusRing}`}>
                GitHub
              </a>
            </li>
          </ul>
          <a href={DEMO_URL} className={primaryBtn}>
            Try the demo
          </a>
        </nav>
      </header>

      <main id="main">
        {/* ---------- Hero ---------- */}
        <section id="top" aria-labelledby="hero-title" className="relative overflow-hidden">
          <Blob color={c.pink} variant={1} className="absolute -left-24 -top-24 w-72 opacity-60 sm:w-96" />
          <Blob color={c.sunshine} variant={2} className="absolute -bottom-32 -right-24 w-80 opacity-50 sm:w-[28rem]" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-8 sm:px-6 md:grid-cols-2 md:pt-16">
            <div>
              <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-1 text-sm font-bold shadow-[0_8px_24px_rgba(30,27,46,0.08)]">
                <Doodle type="sparkle" size={16} /> Voice-first Hindi reading coach
              </p>
              <h1 id="hero-title" className="text-[2.1rem] font-extrabold leading-[1.15] sm:text-5xl md:text-[3.4rem]">
                A reading coach that <WavyUnderline color={c.primary}>talks</WavyUnderline> to parents who can't read
              </h1>
              <p className="mt-5 max-w-xl text-lg text-[#4A4760]">
                Padho Bolo listens to a Class 1–3 child read a short Hindi story, checks every word, and then{" "}
                <strong>speaks</strong> the result to the parent in simple Hindi — so a mother who cannot read the screen can still
                help her child every day.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={DEMO_URL} className={primaryBtn}>
                  Try the demo
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12 H19 M13 6 L19 12 L13 18" />
                  </svg>
                </a>
                <a href={VIDEO_URL} className={secondaryBtn}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                    <path d="M8 5.5 L19 12 L8 18.5 Z" />
                  </svg>
                  Watch 2-min video
                </a>
              </div>
            </div>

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
          </div>
        </section>

        {/* ---------- Problem ---------- */}
        <section aria-labelledby="problem-title" className="relative overflow-hidden py-12">
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 md:grid-cols-2">
            <div className="md:order-2">
              <h2 id="problem-title" className="text-3xl font-extrabold sm:text-4xl">
                She wants to help. She <WavyUnderline color={c.pink}>can't tell</WavyUnderline> if it was right.
              </h2>
              <p className="mt-4 text-lg text-[#4A4760]">
                Millions of parents of Class 1–3 children never had the chance to learn to read well themselves. Teachers check
                oral reading fluency with a stopwatch and paper; at home there is no one to say whether the child read correctly.
              </p>
            </div>
            <PhotoCard
              src="problem.webp"
              alt={ALT.problem}
              width={1200}
              height={670}
              tone="pink"
              tilt={3}
              className="mx-auto w-full max-w-[520px] md:order-1"
            >
              <Doodle type="sparkle" size={30} className="absolute -right-3 -top-4" />
              <FloatingBadge color={c.card} delay={0.4} className="absolute -bottom-4 left-4 text-sm">
                <span aria-hidden="true">🤔</span> सही पढ़ा?
              </FloatingBadge>
            </PhotoCard>
          </div>
        </section>

        {/* ---------- Stats ---------- */}
        <section id="impact" aria-labelledby="impact-title" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <h2 id="impact-title" className="text-3xl font-extrabold sm:text-4xl">
            Why reading fluency matters
          </h2>
          <p className="mt-2 max-w-2xl text-[#4A4760]">
            National goals give context for what Padho Bolo measures — correct words per minute. They are benchmarks, not claims about
            this prototype.
          </p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((s) => (
              <li key={s.label} className={card}>
                <p className="text-4xl font-extrabold leading-none">
                  {s.value}
                  {s.unit && <span className="ml-1 text-lg font-bold text-[#6B6880]">{s.unit}</span>}
                </p>
                <p className="mt-2 font-bold">{s.label}</p>
                <p className="mt-1 text-sm text-[#6B6880]">
                  <span className="sr-only">Source: </span>
                  {s.note}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- How it works ---------- */}
        <section id="how-it-works" aria-labelledby="how-title" className="relative bg-[#F7EFE4] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 id="how-title" className="text-3xl font-extrabold sm:text-4xl">
              How it works
            </h2>
            <p className="mt-2 text-[#4A4760]">One flow, four steps, about two minutes a day.</p>
            <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((s, i) => (
                <li key={s.title} className={`${card} !p-4`}>
                  <div className="relative mb-5">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[20px]"
                      style={{ background: s.bg === c.soft ? c.sunshine : s.bg, transform: `rotate(${i % 2 ? 2 : -2}deg)` }}
                    />
                    <img
                      src={`${import.meta.env.BASE_URL}images/${s.img}`}
                      alt={s.alt}
                      width={800}
                      height={445}
                      loading="lazy"
                      decoding="async"
                      className="relative block aspect-[16/10] w-full rounded-[18px] border-4 border-white object-cover"
                    />
                    <span className="absolute -bottom-4 left-3">
                      <Icon bg={s.bg}>{s.icon}</Icon>
                    </span>
                  </div>
                  <h3 className="mt-6 text-xl font-bold">
                    <span className="text-[#6B6880]">{i + 1}. </span>
                    {s.title}
                  </h3>
                  <p className="font-semibold text-[#4A4760]" lang="hi">
                    {s.hi}
                  </p>
                  <p className="mt-2 text-[#4A4760]">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- Why voice ---------- */}
        <section aria-labelledby="voice-title" className="relative overflow-hidden py-16">
          <Blob color={c.periwinkle} variant={3} className="absolute -left-20 top-10 w-72 opacity-25" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 md:grid-cols-2">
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
            <div>
              <h2 id="voice-title" className="text-3xl font-extrabold sm:text-4xl">
                Why <WavyUnderline color={c.periwinkle}>voice</WavyUnderline> first?
              </h2>
              <ul className="mt-6 space-y-5">
                {[
                  { t: "The parent may not read", b: "Every instruction and every result is spoken in simple Hindi. Icons and colours support; text is never the only signal." },
                  { t: "Existing tools serve schools", b: "Great AI reading assessments exist for teachers and states. Padho Bolo is built for the parent at home." },
                  { t: "Feedback she can act on", b: "\"आज 42 शब्द प्रति मिनट — कल से 5 ज़्यादा।\" Clear numbers, tricky words and tomorrow's practice." },
                ].map((p) => (
                  <li key={p.t} className="flex gap-4">
                    <span aria-hidden="true" className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F59E0B] font-bold text-[#1F1300]">
                      ✓
                    </span>
                    <div>
                      <h3 className="text-lg font-bold">{p.t}</h3>
                      <p className="text-[#4A4760]">{p.b}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ---------- Privacy & tech ---------- */}
        <section id="privacy" aria-labelledby="privacy-title" className="bg-[#F7EFE4] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 id="privacy-title" className="text-3xl font-extrabold sm:text-4xl">
              Private by design, open by default
            </h2>
            <p className="mt-2 max-w-2xl text-[#4A4760]">
              Scores are computed by deterministic, tested code — never by an AI model. An optional local LLM only helps with the
              wording of feedback.
            </p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {tech.map((t) => (
                <li key={t.title} className={card}>
                  <Icon bg={t.bg}>{t.icon}</Icon>
                  <h3 className="text-xl font-bold">{t.title}</h3>
                  <p className="mt-2 text-[#4A4760]">{t.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------- Families & community ---------- */}
        <section aria-labelledby="community-title" className="relative overflow-hidden py-16">
          <Blob color={c.sunshine} variant={1} className="absolute -right-24 top-0 w-72 opacity-40" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 md:grid-cols-2">
            <div>
              <h2 id="community-title" className="text-3xl font-extrabold sm:text-4xl">
                Small wins the whole <WavyUnderline color={c.primary}>family</WavyUnderline> can hear
              </h2>
              <p className="mt-4 text-lg text-[#4A4760]">
                A daily two-minute reading turns into a moment to celebrate at home. Next on our roadmap: helping community groups
                and NGOs run reading circles, with an opt-in dashboard and consent-based sync.
              </p>
              <PhotoCard
                src="celebration.webp"
                alt={ALT.celebration}
                width={1200}
                height={670}
                tone="pink"
                tilt={-2}
                className="mt-8 w-full max-w-[420px]"
              >
                <FloatingBadge color={c.card} delay={0.5} className="absolute -right-3 -top-4 text-sm">
                  <span aria-hidden="true">⭐</span> नया रिकॉर्ड
                </FloatingBadge>
              </PhotoCard>
            </div>
            <PhotoCard
              src="community.webp"
              alt={ALT.community}
              width={1200}
              height={670}
              tone="periwinkle"
              tilt={3}
              className="mx-auto w-full max-w-[540px]"
            >
              <Doodle type="star" size={32} className="absolute -left-3 -top-4" />
              <Doodle type="squiggle" size={44} className="absolute -bottom-6 right-12" />
              <FloatingBadge color={c.sunshine} delay={0.9} className="absolute -left-3 bottom-8 text-sm">
                Roadmap
              </FloatingBadge>
            </PhotoCard>
          </div>
        </section>

        {/* ---------- Quotes ---------- */}
        <section aria-labelledby="quotes-title" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="quotes-title" className="text-3xl font-extrabold sm:text-4xl">
              What we hope to hear
            </h2>
            <p className="rounded-full bg-[#FEF3C7] px-4 py-1 text-sm font-bold">Illustrative — pilot feedback coming soon</p>
          </div>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {quotes.map((q) => (
              <li key={q.who} className={`${card} relative`}>
                <p className="mb-3 inline-block rounded-full bg-[#F7EFE4] px-3 py-0.5 text-xs font-bold uppercase tracking-wide text-[#4A4760]">
                  Illustrative
                </p>
                <blockquote>
                  <p className="text-lg font-semibold" lang={/[ऀ-ॿ]/.test(q.text) ? "hi" : "en"}>
                    “{q.text}”
                  </p>
                  {q.en && <p className="mt-2 text-sm text-[#6B6880]">({q.en})</p>}
                </blockquote>
                <p className="mt-4 text-sm font-bold text-[#4A4760]">— {q.who} (illustrative, not a real quote)</p>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- CTA band ---------- */}
        <section aria-labelledby="cta-title" className="px-4 pb-16 sm:px-6">
          <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-6 overflow-hidden rounded-[32px] bg-[#FAD565] px-6 py-12 text-center sm:flex-row sm:text-left">
            <Owl mood="happy" size={120} />
            <div className="flex-1">
              <h2 id="cta-title" className="text-2xl font-extrabold sm:text-3xl">
                Hear it for yourself
              </h2>
              <p className="mt-1 text-[#1E1B2E]">Open the demo on an Android phone in Chrome — no sign-up, no API keys.</p>
            </div>
            <a href={DEMO_URL} className={darkBtn}>
              Try the demo
            </a>
          </div>
        </section>
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="bg-[#1E1B2E] text-[#F3F1FA]">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3">
          <div>
            <p className="flex items-center gap-2 text-xl font-bold">
              <Owl mood="idle" size={40} /> पढ़ो बोलो / Padho Bolo
            </p>
            <p className="mt-3 text-[#C9C6D9]">A voice-first Hindi reading coach for parents. Open source, MIT licensed.</p>
          </div>
          <nav aria-label="Footer">
            <h2 className="text-base font-bold">Explore</h2>
            <ul className="mt-3 space-y-2 text-[#C9C6D9]">
              {navLinks.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className={`rounded hover:text-white hover:underline ${focusRingDark}`}>
                    {l.label}
                  </a>
                </li>
              ))}
              <li>
                <a href={DEMO_URL} className={`rounded hover:text-white hover:underline ${focusRingDark}`}>
                  Try the demo
                </a>
              </li>
            </ul>
          </nav>
          <div>
            <h2 className="text-base font-bold">Project</h2>
            <ul className="mt-3 space-y-2 text-[#C9C6D9]">
              <li>
                <a href={GITHUB_URL} className={`rounded hover:text-white hover:underline ${focusRingDark}`}>
                  Source code on GitHub
                </a>
              </li>
              <li>
                <a href={`${GITHUB_URL}/blob/main/contracts/scoring-spec.md`} className={`rounded hover:text-white hover:underline ${focusRingDark}`}>
                  How scoring works
                </a>
              </li>
              <li>Built by the Padho Bolo team</li>
            </ul>
          </div>
        </div>
        <p className="border-t border-white/10 px-4 py-4 text-center text-sm text-[#C9C6D9]">
          Statistics cited are public benchmarks for context. Images are AI-generated and illustrative.
        </p>
      </footer>
    </div>
  );
}
