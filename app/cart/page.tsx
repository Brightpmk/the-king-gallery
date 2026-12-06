import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { CartView } from "@/components/cart/CartView";
import { StoreStepProgress } from "@/components/storefront/StoreStepProgress";
import { getStoreOrderRules } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cart — ตะกร้าสินค้า"
};

export default async function CartPage() {
  const rules = await getStoreOrderRules();

  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <div className="content-container">
          <section className="step-section" aria-label="ตะกร้าสินค้า">
            <StoreStepProgress current="cart" />
            <CartView initialRules={rules} />
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
