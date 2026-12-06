import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { JerseyCustomizationView } from "@/components/checkout/JerseyCustomizationView";
import { StoreStepProgress } from "@/components/storefront/StoreStepProgress";
import { getStoreOrderRules } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Personalize — สกรีนชื่อและหมายเลข"
};

export default async function JerseyCustomizationPage() {
  const rules = await getStoreOrderRules();

  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <div className="content-container">
          <section className="step-section" aria-label="สกรีนชื่อและหมายเลข">
            <StoreStepProgress current="customize" />
            <JerseyCustomizationView initialRules={rules} />
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
