import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { CheckoutStepBar } from "@/components/checkout/CheckoutStepBar";
import { JerseyCustomizationView } from "@/components/checkout/JerseyCustomizationView";
import { getStoreOrderRules } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "กรอกชื่อและหมายเลขสกรีน"
};

export default async function JerseyCustomizationPage() {
  const rules = await getStoreOrderRules();

  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <CheckoutStepBar current="customize" />

        <section
          className="editorial-banner"
          aria-labelledby="customize-heading"
        >
          <div className="container editorial-banner-grid">
            <div className="editorial-banner-copy">
              <p className="eyebrow">Step 02 — Jersey Personalization</p>
              <h1 id="customize-heading" className="display-lg">
                สกรีนชื่อ &amp; หมายเลขประจำตัว
              </h1>
              <p className="th-body flush-bottom">
                ระบบสร้างแบบฟอร์มแยกตามจำนวนเสื้อทุกตัวในตะกร้าโดยอัตโนมัติ
                กรุณาระบุชื่อและหมายเลขที่ต้องการสกรีนให้ครบถ้วนทุกตัว
              </p>
            </div>
          </div>
        </section>

        <section
          className="editorial-section"
          aria-label="แบบฟอร์มสกรีนเสื้อแต่ละตัว"
        >
          <div className="container">
            <JerseyCustomizationView initialRules={rules} />
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
