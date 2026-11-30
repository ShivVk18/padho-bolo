"use client";
// Last-resort boundary (a crash in the root layout or the app frame itself). Plain markup only: it
// replaces the root layout, so no fonts, providers or app state are available here.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="hi">
      <body style={{ margin: 0, background: "#FBF6EF", color: "#1E1B2E", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 20, padding: 16, textAlign: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- static asset, no layout needed */}
          <img src="/images/owl-think.png" alt="" width={150} height={150} />
          <h1 style={{ fontSize: 28, margin: 0 }}>कुछ गड़बड़ हो गई</h1>
          <p style={{ margin: 0 }}>Something went wrong.</p>
          <div style={{ display: "flex", gap: 12 }}>
            <button type="button" onClick={reset} style={{ minHeight: 56, padding: "0 24px", borderRadius: 999, border: "1px solid #1E1B2E33", background: "#fff", fontSize: 18 }}>
              फिर कोशिश करें
            </button>
            <a href="/home" style={{ minHeight: 56, padding: "0 24px", borderRadius: 999, background: "#F59E0B", color: "#1F1300", fontSize: 18, fontWeight: 700, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
              घर जाएँ
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
