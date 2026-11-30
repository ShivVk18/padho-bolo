"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { EASE } from "./motionUtils";
import {
  animate,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type Variants,
} from "framer-motion";


const fadeUp: Variants = {
  hidden: { opacity: 0, y: 28 },
  show: (delay: number = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.9, ease: EASE, delay } }),
};

type Tag = "div" | "section" | "ul" | "ol" | "li" | "p" | "span" | "figure" | "header";

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: Tag;
  id?: string;
}

/** Fades + rises into place the first time it scrolls into view. */
export function Reveal({ children, className, delay = 0, as = "div", id }: RevealProps) {
  const reduce = useReducedMotion();
  const M = motion[as] as typeof motion.div;
  if (reduce) return <M className={className} id={id}>{children}</M>;
  return (
    <M
      id={id}
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
      variants={fadeUp}
      custom={delay}
    >
      {children}
    </M>
  );
}

/** Container that staggers its <StaggerItem> children as it enters view. */
export function Stagger({ children, className, as = "ul", gap = 0.09 }: { children: ReactNode; className?: string; as?: Tag; gap?: number }) {
  const reduce = useReducedMotion();
  const M = motion[as] as typeof motion.ul;
  return (
    <M
      className={className}
      initial={reduce ? false : "hidden"}
      whileInView="show"
      viewport={{ once: true, amount: 0.15 }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: gap } } }}
    >
      {children}
    </M>
  );
}

export function StaggerItem({ children, className, as = "li" }: { children: ReactNode; className?: string; as?: Tag }) {
  const M = motion[as] as typeof motion.li;
  return (
    <M className={className} variants={fadeUp}>
      {children}
    </M>
  );
}

/**
 * Splits a headline into words that rise in one after another on load.
 * Text content stays identical (words keep their spaces) for screen readers and tests.
 */
export function WordsRise({ children, delay = 0.1 }: { children: ReactNode[]; delay?: number }) {
  const reduce = useReducedMotion();
  // Flatten into tokens: whitespace stays plain text, words/elements animate in order.
  const tokens = children.flatMap((part, k) =>
    typeof part === "string"
      ? part.split(/(\s+)/).filter(Boolean).map((w, j) => ({ key: `${k}-${j}`, node: w as ReactNode, space: /^\s+$/.test(w) }))
      : [{ key: `${k}`, node: part, space: false }],
  );
  const order = tokens.map((_, idx) => tokens.slice(0, idx).filter((t) => !t.space).length);
  return (
    <>
      {tokens.map((t, idx) =>
        t.space ? (
          t.node
        ) : reduce ? (
          <span key={t.key}>{t.node}</span>
        ) : (
          <motion.span
            key={t.key}
            className="inline-block"
            initial={{ opacity: 0, y: "0.5em", filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.9, ease: EASE, delay: delay + order[idx] * 0.06 }}
          >
            {t.node}
          </motion.span>
        ),
      )}
    </>
  );
}

/** Counts every number inside `value` (e.g. "45–60", "100%") up from 0 when visible. */
export function CountUp({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  const nums = value.match(/\d+/g)?.map(Number) ?? [];
  const hasNums = nums.length > 0;
  const [progress, setProgress] = useState(reduce || !hasNums ? 1 : 0);

  useEffect(() => {
    if (!inView || reduce || !hasNums) return;
    const controls = animate(0, 1, { duration: 1.4, ease: EASE, onUpdate: setProgress });
    return () => controls.stop();
  }, [inView, reduce, hasNums]);

  const shown = value
    .split(/(\d+)/)
    .map((part) => (/^\d+$/.test(part) ? String(Math.round(Number(part) * progress)) : part))
    .join("");
  return (
    <span ref={ref} className={className}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true">{shown}</span>
    </span>
  );
}

/** Thin orange reading-progress bar pinned to the top of the viewport. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });
  return (
    <motion.div
      aria-hidden="true"
      className="fixed inset-x-0 top-0 z-[60] h-[3px] origin-left bg-[#F59E0B]"
      style={{ scaleX }}
    />
  );
}

/** Gentle vertical parallax for a decorative/hero element. */
export function Parallax({ children, className, distance = 40 }: { children: ReactNode; className?: string; distance?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [distance, -distance]);
  return (
    <motion.div ref={ref} className={className} style={reduce ? undefined : { y }}>
      {children}
    </motion.div>
  );
}

/** Hero image entrance: a soft scale + rotate in (skipped with reduced motion). */
export function HeroEntrance({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, scale: 0.94, rotate: -2 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ duration: 1.2, ease: EASE, delay: 0.25 }}
    >
      {children}
    </motion.div>
  );
}
