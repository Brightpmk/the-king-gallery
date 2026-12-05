import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFoundPage() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <section className="hero-section" aria-labelledby="not-found-heading">
          <div className="container">
            <div className="hero-stack">
              <p className="eyebrow">404 — Not Found</p>
              <h1 id="not-found-heading" className="display-lg">
                ไม่พบหน้าที่คุณต้องการ
              </h1>
              <p className="th-body flush-bottom">
                ลิงก์นี้อาจถูกย้ายหรือยังไม่เปิดให้บริการ กรุณากลับไปที่หน้าหลัก
              </p>
              <div>
                <Link href="/" className="btn-primary th-cta">
                  กลับหน้าหลัก
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
