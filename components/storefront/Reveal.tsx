"use client";

import {
  createElement,
  useEffect,
  useRef,
  type CSSProperties,
  type ElementType,
  type ReactNode
} from "react";

/**
 * First-appearance scroll reveals.
 *
 * - Server markup is always fully visible, so content never depends on
 *   JavaScript, hydration, or the async Motion feature bundle.
 * - After mount, only elements that sit below the first viewport are hidden;
 *   anything already in view stays put (no flash, no delayed purchasing UI).
 * - Each element reveals exactly once through an IntersectionObserver, then
 *   the observer is released. No work happens on later scrolls.
 * - Pure CSS transitions on `opacity` / `transform` (compositor only). See
 *   the "Scroll Reveal" block in `styles/storefront.css`.
 * - Reduced motion: nothing is ever hidden.
 */

export type RevealVariant = "rise" | "mask" | "fade";

export function useReveal<T extends HTMLElement = HTMLElement>(
  variant: RevealVariant = "rise",
  delayMs = 0
) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Already in (or above) the first viewport: leave it visible, no replay.
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;

    el.dataset.kgState = "pending";

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
            el.dataset.kgState = "shown";
            observer.disconnect();
            return;
          }
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.01 }
    );
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  return {
    ref,
    "data-kg-reveal": variant,
    style: delayMs
      ? ({ "--kg-reveal-delay": `${delayMs}ms` } as CSSProperties)
      : undefined
  };
}

type RevealProps = {
  as?: ElementType;
  variant?: RevealVariant;
  delay?: number;
  className?: string;
  children: ReactNode;
};

/** Generic reveal wrapper for blocks such as service columns or banners. */
export function Reveal({
  as = "div",
  variant = "rise",
  delay = 0,
  className,
  children
}: RevealProps) {
  const reveal = useReveal<HTMLElement>(variant, delay);
  return createElement(as, { className, ...reveal }, children);
}

type RevealHeadingProps = {
  as?: "h1" | "h2" | "h3";
  id?: string;
  className?: string;
  delay?: number;
  children: ReactNode;
};

/**
 * Heading whose text rises out of an overflow mask (line-reveal) the first
 * time it scrolls into view. The heading element itself, its id, and its
 * text stay intact for semantics and `aria-labelledby`.
 */
export function RevealHeading({
  as = "h2",
  id,
  className,
  delay = 0,
  children
}: RevealHeadingProps) {
  const reveal = useReveal<HTMLSpanElement>("mask", delay);
  return createElement(
    as,
    { id, className },
    <span className="kg-mask" {...reveal}>
      <span className="kg-mask-inner">{children}</span>
    </span>
  );
}
