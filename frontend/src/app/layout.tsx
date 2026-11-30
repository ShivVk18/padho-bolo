import type { Metadata, Viewport } from "next";
import { Baloo_2, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const baloo = Baloo_2({
  variable: "--font-baloo",
  subsets: ["latin", "devanagari"],
  weight: ["400", "600", "700", "800"],
  display: "swap",
});

const notoDeva = Noto_Sans_Devanagari({
  variable: "--font-noto-deva",
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const DESCRIPTION =
  "Voice-first Hindi reading coach for parents: a child reads a short story aloud, the app checks every word and speaks the result in simple Hindi.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "पढ़ो बोलो — Padho Bolo", template: "%s · पढ़ो बोलो" },
  description: DESCRIPTION,
  applicationName: "पढ़ो बोलो",
  icons: { icon: "/favicon.svg", apple: "/images/owl-wave.png" },
  appleWebApp: { capable: true, title: "पढ़ो बोलो", statusBarStyle: "default" },
  openGraph: {
    type: "website",
    title: "पढ़ो बोलो — Padho Bolo",
    description: DESCRIPTION,
    locale: "hi_IN",
    images: [{ url: "/images/hero.webp", width: 1200, height: 670, alt: "A mother listening to her child read a Hindi story" }],
  },
  twitter: { card: "summary_large_image", images: ["/images/hero.webp"] },
};

export const viewport: Viewport = {
  themeColor: "#F59E0B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="hi" data-scroll-behavior="smooth" className={`${baloo.variable} ${notoDeva.variable}`}>
      <body>{children}</body>
    </html>
  );
}
