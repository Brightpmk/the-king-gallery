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
              style={{ width: "160px", height: "16px", marginBottom: "24px" }}
            />
            <div className="detail-split">
              <div
                className="skeleton-block"
                style={{ aspectRatio: "1 / 1", width: "100%" }}
              />
              <div style={{ display: "grid", gap: "16px" }}>
                <div
                  className="skeleton-block"
                  style={{ width: "70%", height: "38px" }}
                />
                <div
                  className="skeleton-block"
                  style={{ width: "45%", height: "18px" }}
                />
                <div
                  className="skeleton-block"
                  style={{ width: "110px", height: "28px" }}
                />
                <div
                  className="skeleton-block"
                  style={{ width: "100%", height: "96px" }}
                />
                <div
                  className="skeleton-block"
                  style={{ width: "100%", height: "48px" }}
                />
              </div>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
