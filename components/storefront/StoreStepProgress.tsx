"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useCart } from "@/components/CartProvider";

export type StoreFlowStep =
  | "collection"
  | "shop"
  | "cart"
  | "customize"
  | "details"
  | "payment"
  | "review";

type RailStepId =
  | "university"
  | "collection"
  | "shop"
  | "cart"
  | "customize"
  | "details"
  | "payment"
  | "review";

const RAIL_STEPS: ReadonlyArray<{ id: RailStepId; label: string }> = [
  { id: "university", label: "University" },
  { id: "collection", label: "Collection" },
  { id: "shop", label: "Shop" },
  { id: "cart", label: "Cart" },
  { id: "customize", label: "Customize" },
  { id: "details", label: "Details" },
  { id: "payment", label: "Payment" },
  { id: "review", label: "Review" }
];

type StoreStepProgressProps = {
  current: StoreFlowStep;
  universitySlug?: string;
  collectionSlug?: string;
};

export function StoreStepProgress({
  current,
  universitySlug,
  collectionSlug
}: StoreStepProgressProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const { hydrated, cart, totalQuantity } = useCart();

  const effectiveUniSlug =
    universitySlug ?? (hydrated ? cart.university?.slug : undefined);
  const effectiveColSlug =
    collectionSlug ?? (hydrated ? cart.lines[0]?.collectionSlug : undefined);
  const hasCartItems = hydrated && totalQuantity > 0;

  const currentIndex = Math.max(
    0,
    RAIL_STEPS.findIndex((step) => step.id === current)
  );
  const currentStep = RAIL_STEPS[currentIndex] ?? RAIL_STEPS[0];

  useEffect(() => {
    const rail = railRef.current;
    const active = rail?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!rail || !active) {
      return;
    }

    // Center the active step horizontally inside the rail without triggering
    // vertical document scroll (which could pull top content under the sticky header).
    const targetLeft =
      active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
    rail.scrollTo({ left: Math.max(0, targetLeft), behavior: "auto" });
  }, [current]);

  function resolveHref(id: RailStepId, index: number): string | null {
    if (id === current) return null;
    if (id === "university") return "/";
    if (id === "collection") {
      return effectiveUniSlug ? `/shop/${effectiveUniSlug}` : null;
    }
    if (id === "shop") {
      if (effectiveUniSlug && effectiveColSlug) {
        return `/shop/${effectiveUniSlug}/${effectiveColSlug}`;
      }
      return effectiveUniSlug ? `/shop/${effectiveUniSlug}` : null;
    }
    if (id === "cart") {
      return hasCartItems || index < currentIndex ? "/cart" : null;
    }
    if (id === "customize") {
      return hasCartItems || index < currentIndex
        ? "/checkout/customize"
        : null;
    }
    if (id === "details") {
      return index < currentIndex ? "/checkout/details" : null;
    }
    if (id === "payment") {
      return index < currentIndex ? "/checkout/payment" : null;
    }
    return null;
  }

  return (
    <nav className="progress" aria-label="Checkout progress">
      <div className="progress-rail" ref={railRef}>
        {RAIL_STEPS.map((step, index) => {
          const isCurrent = step.id === current;
          const href = resolveHref(step.id, index);

          if (href) {
            return (
              <Link key={step.id} href={href} className="progress-step">
                {step.label}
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
              {step.label}
            </span>
          );
        })}
      </div>

      <div className="progress-track">
        <span
          className="progress-fill"
          style={{
            width: `${((currentIndex + 1) / RAIL_STEPS.length) * 100}%`
          }}
        />
      </div>

      <p className="progress-count">
        {`Step ${currentIndex + 1} of ${RAIL_STEPS.length} · ${currentStep?.label ?? "Shop"}`}
      </p>
    </nav>
  );
}
