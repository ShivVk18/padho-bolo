"use client";
import Link from "next/link";
// Landing navbar: sticky, frosted once scrolled, with the mobile menu. The only stateful part of
// the otherwise server-rendered landing page.
import { useState } from "react";
import { Owl } from "@/components/decor";
import { useScrolled } from "./motionUtils";
import { DEMO_URL, focusRing, GITHUB_URL, navLinks, primaryBtn } from "./shared";

export function LandingNav() {
  const scrolled = useScrolled(40);
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <>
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
          <a href="#top" className={`flex items-center gap-2 rounded-md ${focusRing}`} aria-label="पढ़ो बोलो / Padho Bolo — home">
            <Owl mood="idle" size={44} />
            <span className="whitespace-nowrap text-lg font-bold leading-tight tracking-tight sm:text-xl" aria-hidden="true">
              पढ़ो बोलो <span className="hidden font-semibold text-[#6B6880] min-[400px]:inline">/ Padho Bolo</span>
            </span>
          </a>
          <ul className="hidden items-center gap-1 rounded-md border border-[#1E1B2E]/[0.07] bg-white/60 p-1 backdrop-blur md:flex">
            {[...navLinks, { href: GITHUB_URL, label: "GitHub" }].map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  className={`relative block rounded-md px-4 py-2 text-[15px] font-semibold text-[#4A4760] transition-colors duration-300 hover:bg-white hover:text-[#1E1B2E] ${focusRing}`}
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="flex shrink-0 items-center gap-2">
            <Link href={DEMO_URL} className={`${primaryBtn} !min-h-[44px] shrink-0 !px-5 !text-sm sm:!min-h-[52px] sm:!px-7 sm:!text-base`}>
              Try the demo
            </Link>
            <button
              type="button"
              className={`inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#1E1B2E]/15 bg-white/80 md:hidden ${focusRing}`}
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
          <div id="landing-menu" className="mx-4 mb-3 rounded-xl border border-[#1E1B2E]/10 bg-white p-2 shadow-[0_16px_40px_rgba(30,27,46,0.16)] md:hidden">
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
    </>
  );
}
