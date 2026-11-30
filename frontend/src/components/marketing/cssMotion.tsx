// Above-the-fold entrances done in CSS (globals.css: .rise-in, .word-rise) so they start with the
// first paint, before any JavaScript: the hero text is the landing page's LCP element, and a
// JS-driven fade (framer-motion) kept it invisible until hydration. Server Components; same look.
import type { CSSProperties, ReactNode } from "react";

export function RiseIn({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <div className={`rise-in ${className}`} style={{ animationDelay: `${delay}s` }}>
      {children}
    </div>
  );
}

/** Words of a heading rise in one by one (whitespace stays plain text). */
export function WordsRiseCss({ children, delay = 0.1 }: { children: ReactNode[]; delay?: number }) {
  const tokens = children.flatMap((part, k) =>
    typeof part === "string"
      ? part.split(/(\s+)/).filter(Boolean).map((w, j) => ({ key: `${k}-${j}`, node: w as ReactNode, space: /^\s+$/.test(w) }))
      : [{ key: `${k}`, node: part, space: false }],
  );
  let n = 0;
  return (
    <>
      {tokens.map((t) => {
        if (t.space) return t.node;
        const style: CSSProperties = { animationDelay: `${delay + n++ * 0.06}s` };
        return (
          <span key={t.key} className="word-rise" style={style}>
            {t.node}
          </span>
        );
      })}
    </>
  );
}
