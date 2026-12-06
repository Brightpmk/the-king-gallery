import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { CartView } from "@/components/cart/CartView";
import { CheckoutStepBar } from "@/components/checkout/CheckoutStepBar";
import { getStoreOrderRules } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ตะกร้าสินค้า"
};

export default async function CartPage() {
  const rules = await getStoreOrderRules();

  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <CheckoutStepBar current="cart" />

        <section className="editorial-banner" aria-labelledby="cart-heading">
          <div className="container editorial-banner-grid">
            <div className="editorial-banner-copy">
              <p className="eyebrow">Step 01 — Shopping Bag</p>
              <h1 id="cart-heading" className="display-lg">
                ตะกร้าสินค้า
              </h1>
              <p className="th-body flush-bottom">
                ตรวจสอบดีไซน์ ไซส์ และจำนวนเสื้อให้เรียบร้อยก่อนเข้าสู่ขั้นตอนกรอกชื่อและหมายเลขสกรีนเฉพาะบุคคล
              </p>
            </div>
          </div>
        </section>

        <section className="editorial-section" aria-label="รายการในตะกร้า">
          <div className="container">
            <CartView initialRules={rules} />
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
