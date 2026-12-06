import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "ติดตามคำสั่งซื้อ"
};

export default function TrackingPlaceholderPage() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <div className="content-container">
          <section className="step-section" aria-labelledby="tracking-heading">
            <Link className="detail-back" href="/">
              ← Universities
            </Link>

            <div className="state">
              <span className="state-mark" aria-hidden="true">
                ◇
              </span>
              <h1 id="tracking-heading">ติดตามสถานะคำสั่งซื้อ</h1>
              <p>
                ระบบค้นหาและติดตามสถานะพรีออเดอร์ด้วยชื่อ-นามสกุลหรือเบอร์โทรศัพท์จะเปิดใช้งานในขั้นตอนถัดไป
              </p>
              <Link href="/" className="btn btn-primary btn-sm is-thai">
                กลับไปเลือกชมสินค้า
              </Link>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
