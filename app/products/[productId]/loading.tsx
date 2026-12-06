import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function ProductDetailLoading() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main" aria-busy="true">
        <span className="sr-only">กำลังโหลดรายละเอียดสินค้า...</span>
        <div className="content-container">
          <section className="step-section detail-section">
            <div
              className="skeleton-block"
              style={{ aspectRatio: "4 / 3", width: "100%", marginBottom: "20px" }}
            />
            <div style={{ display: "grid", gap: "12px" }}>
              <div className="skeleton-block" style={{ width: "140px", height: "12px" }} />
              <div className="skeleton-block" style={{ width: "65%", height: "34px" }} />
              <div className="skeleton-block" style={{ width: "100px", height: "28px" }} />
              <div className="skeleton-block" style={{ width: "100%", height: "88px" }} />
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
