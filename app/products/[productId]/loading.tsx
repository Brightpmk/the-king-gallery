import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function ProductDetailLoading() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main" aria-busy="true">
        <span className="sr-only">กำลังโหลดรายละเอียดสินค้า...</span>
        <section className="pdp-section">
          <div className="container pdp-layout">
            <div
              className="skeleton-block"
              style={{ aspectRatio: "4 / 5", width: "100%" }}
            />
            <div style={{ display: "grid", gap: "18px" }}>
              <div className="skeleton-block" style={{ width: "140px", height: "16px" }} />
              <div className="skeleton-block" style={{ width: "75%", height: "42px" }} />
              <div className="skeleton-block" style={{ width: "120px", height: "32px" }} />
              <div className="skeleton-block" style={{ width: "100%", height: "120px" }} />
              <div className="skeleton-block" style={{ width: "100%", height: "48px" }} />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
