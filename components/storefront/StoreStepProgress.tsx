"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { AnimatePresence, m } from "motion/react";
import {
  EXIT_EASE,
  LUXURY_EASE
} from "@/components/storefront/StorefrontMotion";

export type StoreFlowStep = "customize" | "details" | "payment" | "review";

const CHECKOUT_STEPS: ReadonlyArray<{
  id: StoreFlowStep;
  label: string;
  labelTh: string;
  href: string;
}> = [
  {
    id: "customize",
    label: "Personalize",
    labelTh: "สกรีนชื่อ & เบอร์",
    href: "/checkout/customize"
  },
  {
    id: "details",
    label: "Details",
    labelTh: "ผู้สั่งซื้อ & จัดส่ง",
    href: "/checkout/details"
  },
  {
    id: "payment",
    label: "Payment",
    labelTh: "ชำระเงิน",
    href: "/checkout/payment"
  },
  {
    id: "review",
    label: "Review",
    labelTh: "ยืนยันคำสั่งซื้อ",
    href: "/checkout/review"
  }
];

function resolveStepFromPathname(pathname: string): StoreFlowStep | null {
  if (pathname.startsWith("/checkout/customize")) return "customize";
  if (pathname.startsWith("/checkout/details")) return "details";
  if (pathname.startsWith("/checkout/payment")) return "payment";
  if (pathname.startsWith("/checkout/review")) return "review";
  return null;
}

/**
 * Persistent 4-step Checkout Progress bar mounted in `app/checkout/layout.tsx`.
 *
 * Derives the active step from `usePathname()` so the component never remounts
 * between steps: the hairline progress fill glides continuously forward and
 * backward, the active step ring slides cleanly between badges, and completed
 * step numerals morph into drawn SVG checkmarks (and back to numerals when
 * navigating backward).
 */
export function StoreStepProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const universitySlug = (searchParams.get("university") ?? "").trim();
  const railRef = useRef<HTMLDivElement | null>(null);

  const current = resolveStepFromPathname(pathname);
  const currentIndex = current
    ? CHECKOUT_STEPS.findIndex((step) => step.id === current)
    : -1;

  useEffect(() => {
    if (!current) return;
    const rail = railRef.current;
    const active = rail?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!rail || !active) return;

    const targetLeft =
      active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
    rail.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
  }, [current]);

  if (!current || currentIndex < 0) {
    return null;
  }

  const progressScale = (currentIndex + 1) / CHECKOUT_STEPS.length;

  return (
    <nav className="progress" aria-label="Checkout progress">
      <div className="progress-rail" ref={railRef}>
        {CHECKOUT_STEPS.map((step, index) => {
          const isCurrent = step.id === current;
          const isPast = index < currentIndex;
          const state = isCurrent ? "current" : isPast ? "past" : "upcoming";

          const inner = (
            <>
              <span
                className="progress-step-badge"
                data-state={state}
                aria-hidden="true"
              >
                {isCurrent ? (
                  <m.span
                    layoutId="checkout-step-active-ring"
                    className="progress-step-ring"
                    transition={{ duration: 0.42, ease: LUXURY_EASE }}
                  />
                ) : null}

                <AnimatePresence mode="wait" initial={false}>
                  {isPast ? (
                    <m.svg
                      key="check"
                      className="progress-step-check"
                      width="11"
                      height="11"
                      viewBox="0 0 12 12"
                      fill="none"
                      initial={{ opacity: 0.25, scale: 0.72 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{
                        opacity: 0,
                        scale: 0.72,
                        transition: { duration: 0.14, ease: EXIT_EASE }
                      }}
                      transition={{ duration: 0.22, ease: LUXURY_EASE }}
                    >
                      <m.path
                        d="M2.25 6.25L4.75 8.75L9.75 3.5"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.28, ease: LUXURY_EASE }}
                      />
                    </m.svg>
                  ) : (
                    <m.span
                      key="num"
                      className="progress-step-num"
                      initial={{ opacity: 0, scale: 0.74 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{
                        opacity: 0,
                        scale: 0.74,
                        transition: { duration: 0.14, ease: EXIT_EASE }
                      }}
                      transition={{ duration: 0.22, ease: LUXURY_EASE }}
                    >
                      {index + 1}
                    </m.span>
                  )}
                </AnimatePresence>
              </span>

              <span className="progress-step-copy">
                <span className="progress-step-en">{step.label}</span>
                <span className="progress-step-th">{step.labelTh}</span>
              </span>
            </>
          );

          if (isPast) {
            const href = universitySlug
              ? `${step.href}?university=${encodeURIComponent(universitySlug)}`
              : step.href;
            return (
              <Link
                key={step.id}
                href={href}
                className="progress-step"
                data-past="true"
              >
                {inner}
              </Link>
            );
          }

          return (
            <span
              key={step.id}
              className="progress-step"
              aria-current={isCurrent ? "step" : undefined}
              aria-disabled={!isCurrent ? "true" : undefined}
            >
              {inner}
            </span>
          );
        })}
      </div>

      <div className="progress-track" aria-hidden="true">
        <m.span
          className="progress-fill"
          initial={false}
          animate={{ scaleX: progressScale }}
          transition={{ duration: 0.44, ease: LUXURY_EASE }}
        />
      </div>
    </nav>
  );
}
