import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { CheckoutReviewView } from "@/components/checkout/CheckoutReviewView";
import { StoreStepProgress } from "@/components/storefront/StoreStepProgress";
import { getLiveStoreCheckoutContext } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Review — ตรวจสอบและยืนยันคำสั่งซื้อ"
};

export default async function CheckoutReviewPage() {
  const { rules } = await getLiveStoreCheckoutContext();

  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <div className="content-container">
          <section className="step-section" aria-label="ตรวจสอบคำสั่งซื้อ">
            <StoreStepProgress current="review" />
            <CheckoutReviewView initialRules={rules} />
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
