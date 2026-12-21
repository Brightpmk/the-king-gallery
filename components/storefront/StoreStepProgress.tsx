"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Check } from "lucide-react";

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

type StoreStepProgressProps = {
  current: StoreFlowStep;
};

export function StoreStepProgress({ current }: StoreStepProgressProps) {
  const searchParams = useSearchParams();
  const universitySlug = (searchParams.get("university") ?? "").trim();
  const railRef = useRef<HTMLDivElement | null>(null);
  const currentIndex = Math.max(
    0,
    CHECKOUT_STEPS.findIndex((step) => step.id === current)
  );

  useEffect(() => {
    const rail = railRef.current;
    const active = rail?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!rail || !active) return;

    const targetLeft =
      active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
    rail.scrollTo({ left: Math.max(0, targetLeft), behavior: "auto" });
  }, [current]);

  return (
    <nav className="progress" aria-label="Checkout progress">
      <div className="progress-rail" ref={railRef}>
        {CHECKOUT_STEPS.map((step, index) => {
          const isCurrent = step.id === current;
          const isPast = index < currentIndex;

          const inner = (
            <>
              <span
                className="progress-step-badge"
                data-state={isCurrent ? "current" : isPast ? "past" : "upcoming"}
                aria-hidden="true"
              >
                {isPast ? (
                  <Check size={11} strokeWidth={2} />
                ) : (
                  index + 1
                )}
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
        <span
          className="progress-fill"
          style={{
            transform: `scaleX(${(currentIndex + 1) / CHECKOUT_STEPS.length})`
          }}
        />
      </div>
    </nav>
  );
}
