import type { Metadata } from "next";
import { JerseyCustomizationView } from "@/components/checkout/JerseyCustomizationView";
import { StoreStepProgress } from "@/components/storefront/StoreStepProgress";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { getStoreOrderRules } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Personalize — สกรีนชื่อและหมายเลข"
};

export default async function JerseyCustomizationPage() {
  const rules = await getStoreOrderRules();

  return (
    <StorefrontShell minimalCheckout>
      <div className="content-container">
        <section className="step-section" aria-label="สกรีนชื่อและหมายเลข">
          <StoreStepProgress current="customize" />
          <JerseyCustomizationView initialRules={rules} />
        </section>
      </div>
    </StorefrontShell>
  );
}
