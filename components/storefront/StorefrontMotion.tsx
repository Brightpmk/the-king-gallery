"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, LazyMotion, MotionConfig, m } from "motion/react";
import { ChevronDown } from "lucide-react";

/**
 * Unified luxury fashion deceleration curve — confident arrival, zero bounce.
 */
export const LUXURY_EASE: readonly [number, number, number, number] = [
  0.16, 1, 0.3, 1
];

export const EXIT_EASE: readonly [number, number, number, number] = [
  0.4, 0, 1, 1
];

const loadMotionFeatures = () =>
  import("@/lib/storefront/motion-features").then((mod) => mod.default);

/**
 * Shared Motion configuration for the customer-facing storefront.
 * Loads `domMax` asynchronously via `LazyMotion` to keep initial hydration
 * fast while supporting shared-element `layoutId` and `AnimatePresence` across
 * drawers, tabs, swatches, and modals. Respects `prefers-reduced-motion`.
 */
export function StorefrontMotionProvider({
  children
}: {
  children: ReactNode;
}) {
  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig
        reducedMotion="user"
        transition={{ duration: 0.3, ease: LUXURY_EASE }}
      >
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

/**
 * Compositor-friendly animated price readout. Smoothly settles upward when
 * size surcharges or quantities update without shifting surrounding layout.
 */
export function AnimatedValue({
  value,
  className
}: {
  value: string;
  className?: string;
}) {
  return (
    <span className={`kg-animated-val${className ? ` ${className}` : ""}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span
          key={value}
          className="kg-animated-val-inner"
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          transition={{ duration: 0.18, ease: LUXURY_EASE }}
        >
          {value}
        </m.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Smooth CSS-grid-animated accordion replacing abrupt native `<details>` snap.
 * Keeps content accessible via button + `aria-expanded` and animates smoothly
 * without JavaScript height measurement or layout thrashing.
 */
export function EditorialAccordion({
  title,
  defaultOpen = false,
  children
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="pdp-accordion" data-open={open ? "true" : "false"}>
      <button
        type="button"
        className="pdp-accordion-summary"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{title}</span>
        <ChevronDown
          size={15}
          strokeWidth={1.5}
          className="pdp-accordion-icon"
          aria-hidden="true"
        />
      </button>
      <div className="pdp-accordion-collapse" aria-hidden={!open}>
        <div className="pdp-accordion-inner">
          <div className="pdp-accordion-body">{children}</div>
        </div>
      </div>
    </div>
  );
}
