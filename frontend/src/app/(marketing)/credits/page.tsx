// "/credits" — where the stories, voices, models, fonts and images come from. Server Component.
import type { Metadata } from "next";
import Link from "next/link";
import { Owl } from "@/components/decor";
import { focusRing } from "@/components/marketing/shared";

export const metadata: Metadata = {
  title: "Credits",
  description: "Stories, voices, models, fonts and images used by Padho Bolo, with their licences.",
};

const credits: { title: string; items: { name: string; detail: string; href?: string }[] }[] = [
  {
    title: "Stories",
    items: [
      {
        name: "Padho Bolo story bank",
        detail:
          "Every Hindi and English reading passage was written for Padho Bolo (not taken from a textbook or a story library). Released with the code under the MIT licence.",
      },
    ],
  },
  {
    title: "Voices and speech",
    items: [
      { name: "Your device's speech engine", detail: "Speaks every message in Hindi (Web Speech API speech synthesis) and, in Chrome, recognises the child's reading unless the in-browser Whisper model is used." },
    ],
  },
  {
    title: "Models",
    items: [
      { name: "OpenAI Whisper small (ONNX)", detail: "Speech recognition running inside the browser, MIT licence.", href: "https://github.com/openai/whisper" },
      { name: "Transformers.js + ONNX Runtime Web", detail: "Runs Whisper and Gemma inside the browser, Apache-2.0 / MIT.", href: "https://huggingface.co/docs/transformers.js" },
      { name: "Gemma 3 1B (ONNX)", detail: "Optional in-browser story writer, under the Gemma Terms of Use.", href: "https://ai.google.dev/gemma/terms" },
      { name: "Google Gemini (optional)", detail: "Phrases feedback and writes practice stories when the site owner sets an API key. Receives only a first name, the score and tricky words.", href: "https://ai.google.dev/gemini-api/terms" },
    ],
  },
  {
    title: "Fonts and images",
    items: [
      { name: "Baloo 2 and Noto Sans Devanagari", detail: "SIL Open Font Licence, served via Google Fonts.", href: "https://fonts.google.com" },
      { name: "Photographs and illustrations", detail: "Images are AI-generated and illustrative; the owl mascot and doodles are original artwork." },
    ],
  },
];

export default function CreditsPage() {
  return (
    <div className="min-h-dvh bg-cream text-ink" style={{ fontFamily: "var(--font-heading)" }}>
      <header className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-6 sm:px-6">
        <Link href="/" className={`flex items-center gap-2 rounded-full ${focusRing}`}>
          <Owl mood="idle" size={40} />
          <span className="text-lg font-bold">पढ़ो बोलो / Padho Bolo</span>
        </Link>
        <Link href="/start" className={`rounded-full bg-primary px-5 py-2.5 font-bold text-on-primary hover:bg-primary-hover ${focusRing}`}>
          Try the demo
        </Link>
      </header>
      <main id="main" className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <h1 className="text-4xl font-extrabold tracking-tight">Credits</h1>
        <p className="mt-3 text-lg text-muted">What Padho Bolo is built from, and under which licence.</p>
        {credits.map((group) => (
          <section key={group.title} className="mt-10" aria-labelledby={`c-${group.title}`}>
            <h2 id={`c-${group.title}`} className="text-2xl font-bold">
              {group.title}
            </h2>
            <ul className="mt-4 space-y-3">
              {group.items.map((it) => (
                <li key={it.name} className="rounded-card bg-card p-5 shadow-card">
                  <p className="font-bold">
                    {it.href ? (
                      <a href={it.href} className={`underline underline-offset-4 ${focusRing}`} rel="noreferrer">
                        {it.name}
                      </a>
                    ) : (
                      it.name
                    )}
                  </p>
                  <p className="mt-1 text-muted">{it.detail}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
      <footer className="bg-footer px-4 py-6 text-center text-sm text-[#C9C6D9]">
        Code: MIT licence. Images are AI-generated and illustrative.
      </footer>
    </div>
  );
}
