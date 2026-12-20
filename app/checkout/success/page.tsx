import type { Metadata } from "next";
import { CheckoutSuccessView } from "@/components/checkout/CheckoutSuccessView";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";

export const metadata: Metadata = {
  title: "Order Placed — สั่งซื้อสำเร็จ"
};

export default function CheckoutSuccessPage() {
  return (
    <StorefrontShell hideCart minimalCheckout>
      <div className="content-container">
        <section className="step-section" aria-label="ยืนยันคำสั่งซื้อสำเร็จ">
          <CheckoutSuccessView />
        </section>
      </div>
    </StorefrontShell>
  );
}
