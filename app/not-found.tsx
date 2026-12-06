import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFoundPage() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <div className="content-container">
          <section className="step-section" aria-labelledby="not-found-heading">
            <div className="state">
              <span className="state-mark" aria-hidden="true">
                404
              </span>
              <h1 id="not-found-heading">ไม่พบหน้าที่คุณต้องการ</h1>
              <p>ลิงก์นี้อาจถูกย้ายหรือยังไม่เปิดให้บริการ กรุณากลับไปที่หน้าหลัก</p>
              <Link href="/" className="btn btn-primary btn-sm is-thai">
                กลับหน้าหลัก
              </Link>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
