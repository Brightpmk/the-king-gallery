import type { Metadata } from "next";
import { CartView } from "@/components/cart/CartView";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { getStoreOrderRules } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shopping Bag — ตะกร้าสินค้า"
};

export default async function CartPage() {
  const rules = await getStoreOrderRules();

  return (
    <StorefrontShell>
      <div className="content-container">
        <section className="step-section" aria-label="ตะกร้าสินค้า">
          <CartView initialRules={rules} />
        </section>
      </div>
    </StorefrontShell>
  );
}
