import type { Metadata } from "next";
import { CheckoutDetailsView } from "@/components/checkout/CheckoutDetailsView";
import { StoreStepProgress } from "@/components/storefront/StoreStepProgress";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { getLiveStoreCheckoutContext } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Details — ข้อมูลผู้สั่งซื้อและจัดส่ง"
};

export default async function CheckoutDetailsPage() {
  const { rules } = await getLiveStoreCheckoutContext();

  return (
    <StorefrontShell minimalCheckout>
      <div className="content-container">
        <section
          className="step-section"
          aria-label="ข้อมูลผู้สั่งซื้อและจัดส่ง"
        >
          <StoreStepProgress current="details" />
          <CheckoutDetailsView initialRules={rules} />
        </section>
      </div>
    </StorefrontShell>
  );
}
