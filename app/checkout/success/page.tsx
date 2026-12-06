import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { CheckoutSuccessView } from "@/components/checkout/CheckoutSuccessView";

export const metadata: Metadata = {
  title: "Order Placed — สั่งซื้อสำเร็จ"
};

export default function CheckoutSuccessPage() {
  return (
    <>
      <SiteHeader hideCart />

      <main id="main-content" className="site-main">
        <div className="content-container">
          <section className="step-section" aria-label="ยืนยันคำสั่งซื้อสำเร็จ">
            <CheckoutSuccessView />
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
