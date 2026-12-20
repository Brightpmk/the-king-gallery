import type { Metadata } from "next";
import { CheckoutPaymentView } from "@/components/checkout/CheckoutPaymentView";
import { StoreStepProgress } from "@/components/storefront/StoreStepProgress";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { getLiveStoreCheckoutContext } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Payment — โอนเงินและอัปโหลดสลิป"
};

export default async function CheckoutPaymentPage() {
  const { rules, payment } = await getLiveStoreCheckoutContext();

  return (
    <StorefrontShell minimalCheckout>
      <div className="content-container">
        <section className="step-section" aria-label="การชำระเงิน">
          <StoreStepProgress current="payment" />
          <CheckoutPaymentView
            initialRules={rules}
            initialPayment={payment}
          />
        </section>
      </div>
    </StorefrontShell>
  );
}
