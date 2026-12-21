import { Suspense, type ReactNode } from "react";
import { CheckoutProvider } from "@/components/checkout/CheckoutProvider";
import { StoreStepProgress } from "@/components/storefront/StoreStepProgress";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";

/**
 * Shared checkout layout that keeps the minimal header, CheckoutProvider, and
 * animated 4-step StoreStepProgress persistently mounted across step route
 * transitions (`/checkout/customize` <-> `details` <-> `payment` <-> `review`)
 * so the progress fill and step indicators animate continuously without
 * remounting or restarting on route changes.
 */
export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return (
    <StorefrontShell minimalCheckout>
      <Suspense fallback={null}>
        <CheckoutProvider>
          <div className="content-container">
            <section className="step-section" aria-label="ขั้นตอนการสั่งซื้อ">
              <StoreStepProgress />
              {children}
            </section>
          </div>
        </CheckoutProvider>
      </Suspense>
    </StorefrontShell>
  );
}
