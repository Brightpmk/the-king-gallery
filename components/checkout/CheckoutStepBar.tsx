import Link from "next/link";

type CheckoutStepId = "cart" | "customize";

const STEPS: ReadonlyArray<{
  id: string;
  label: string;
  href?: string;
}> = [
  { id: "cart", label: "Cart", href: "/cart" },
  { id: "customize", label: "Personalize", href: "/checkout/customize" },
  { id: "delivery", label: "Details" },
  { id: "payment", label: "Payment" },
  { id: "review", label: "Review" }
];

export function CheckoutStepBar({ current }: { current: CheckoutStepId }) {
  const currentIndex = Math.max(
    0,
    STEPS.findIndex((step) => step.id === current)
  );
  const currentStep = STEPS[currentIndex] ?? STEPS[0];

  return (
    <nav className="progress" aria-label="Checkout progress">
      <div className="progress-rail">
        {STEPS.map((step, index) => {
          const isCurrent = index === currentIndex;
          const isDone = index < currentIndex;

          if (isDone && step.href) {
            return (
              <Link
                key={step.id}
                href={step.href}
                className="progress-step"
              >
                {step.label}
              </Link>
            );
          }

          return (
            <span
              key={step.id}
              className="progress-step"
              aria-current={isCurrent ? "step" : undefined}
              aria-disabled={!isCurrent && !isDone ? "true" : undefined}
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
            width: `${((currentIndex + 1) / STEPS.length) * 100}%`
          }}
        />
      </div>

      <p className="progress-count">
        {`Step ${currentIndex + 1} of ${STEPS.length} · ${currentStep?.label ?? "Cart"}`}
      </p>
    </nav>
  );
}
