import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { CheckoutPaymentView } from "@/components/checkout/CheckoutPaymentView";
import { StoreStepProgress } from "@/components/storefront/StoreStepProgress";
import { getLiveStoreCheckoutContext } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Payment — โอนเงินและอัปโหลดสลิป"
};

export default async function CheckoutPaymentPage() {
  const { rules, payment } = await getLiveStoreCheckoutContext();

  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <div className="content-container">
          <section className="step-section" aria-label="การชำระเงิน">
            <StoreStepProgress current="payment" />
            <CheckoutPaymentView
              initialRules={rules}
              initialPayment={payment}
            />
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
