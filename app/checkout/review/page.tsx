import type { Metadata } from "next";
import { CheckoutReviewView } from "@/components/checkout/CheckoutReviewView";
import { StoreStepProgress } from "@/components/storefront/StoreStepProgress";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { getLiveStoreCheckoutContext } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Review — ตรวจสอบและยืนยันคำสั่งซื้อ"
};

export default async function CheckoutReviewPage() {
  const { rules } = await getLiveStoreCheckoutContext();

  return (
    <StorefrontShell minimalCheckout>
      <div className="content-container">
        <section className="step-section" aria-label="ตรวจสอบคำสั่งซื้อ">
          <StoreStepProgress current="review" />
          <CheckoutReviewView initialRules={rules} />
        </section>
      </div>
    </StorefrontShell>
  );
}
