import type { Metadata } from "next";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "ตะกร้าสินค้า"
};

export default function CartShellPage() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <section className="editorial-section" aria-labelledby="cart-shell-heading">
          <div className="container">
            <div className="store-empty-box">
              <ShoppingBag size={28} strokeWidth={1.5} aria-hidden="true" />
              <p className="eyebrow">Shopping Bag</p>
              <h1 id="cart-shell-heading" className="display-lg">
                ตะกร้าสินค้า
              </h1>
              <p className="th-body flush-bottom">
                เลือกชมคอลเลกชันและเพิ่มเสื้อลงตะกร้าเพื่อดำเนินการต่อ
              </p>
              <Link href="/" className="btn-primary th-cta">
                เลือกชมสินค้า
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
