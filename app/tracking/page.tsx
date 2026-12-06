import type { Metadata } from "next";
import Link from "next/link";
import { PackageSearch } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "ติดตามคำสั่งซื้อ (Track Order)"
};

export default function TrackingPlaceholderPage() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <section className="editorial-section" aria-labelledby="tracking-heading">
          <div className="container">
            <div className="store-empty-box">
              <PackageSearch size={28} strokeWidth={1.5} aria-hidden="true" />
              <p className="eyebrow">Order Tracking</p>
              <h1 id="tracking-heading" className="display-lg">
                ติดตามสถานะคำสั่งซื้อ
              </h1>
              <p className="th-body flush-bottom" style={{ maxWidth: "48ch" }}>
                ระบบค้นหาและติดตามสถานะพรีออเดอร์ด้วยชื่อ-นามสกุลหรือเบอร์โทรศัพท์จะเปิดใช้งานพร้อมระบบชำระเงินในลำดับถัดไป
              </p>
              <Link href="/" className="btn-primary th-cta">
                กลับไปเลือกชมสินค้า
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
