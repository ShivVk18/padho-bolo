import { useState, type ReactNode } from "react";

export type CardTone = "pink" | "yellow" | "periwinkle" | "soft";

const TONE_BG: Record<CardTone, string> = {
  pink: "#F4A7C0",
  yellow: "#FAD565",
  periwinkle: "#8E9BFF",
  soft: "#F7EFE4",
};

export interface PhotoCardProps {
  /** File name inside /public/images, e.g. "hero.webp". */
  src: string;
  /** Descriptive alt text, English and Hindi. */
  alt: string;
  width: number;
  height: number;
  tone: CardTone;
  /** Tilt the coloured backing shape (degrees) for a playful, hand-placed look. */
  tilt?: number;
  /** Eager-load above-the-fold images. */
  priority?: boolean;
  /** Rendered instead of the photo if it fails to load (e.g. an original SVG illustration). */
  fallback?: ReactNode;
  /** Doodles / floating badges positioned around the card. */
  children?: ReactNode;
  className?: string;
  imgClassName?: string;
}

/**
 * A photo sitting on a rounded, coloured backing shape (pink / yellow / periwinkle),
 * with room for doodles and floating badges around it.
 */
export function PhotoCard({
  src,
  alt,
  width,
  height,
  tone,
  tilt = -3,
  priority = false,
  fallback,
  children,
  className = "",
  imgClassName = "",
}: PhotoCardProps) {
  const [failed, setFailed] = useState(false);
  return (
    <figure className={`relative m-0 ${className}`}>
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-[32px]"
        style={{ background: TONE_BG[tone], transform: `rotate(${tilt}deg) scale(1.03)` }}
      />
      <div className="relative overflow-hidden rounded-[28px] border-[6px] border-white bg-[#F7EFE4] shadow-[0_8px_24px_rgba(30,27,46,0.12)]">
        {failed && fallback ? (
          fallback
        ) : (
          <img
            src={`${import.meta.env.BASE_URL}images/${src}`}
            alt={alt}
            width={width}
            height={height}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            {...(priority ? { fetchPriority: "high" as const } : {})}
            onError={() => setFailed(true)}
            className={`block h-auto w-full object-cover ${imgClassName}`}
          />
        )}
      </div>
      {children}
    </figure>
  );
}
