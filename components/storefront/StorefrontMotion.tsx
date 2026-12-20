"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";

/**
 * Shared Motion configuration for the customer-facing storefront.
 * Respects `prefers-reduced-motion` globally and provides an editorial
 * deceleration curve for purposeful UI transitions.
 */
export const LUXURY_EASE: readonly [number, number, number, number] = [
  0.22, 1, 0.36, 1
];

export function StorefrontMotionProvider({
  children
}: {
  children: ReactNode;
}) {
  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.28, ease: LUXURY_EASE }}
    >
      {children}
    </MotionConfig>
  );
}
