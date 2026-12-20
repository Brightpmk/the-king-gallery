import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function ProductDetailLoading() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main" aria-busy="true">
        <span className="kg-loading-rule" aria-hidden="true" />
        <span className="sr-only">กำลังโหลดรายละเอียดสินค้า...</span>
        <div className="content-container">
          <section className="pdp-section">
            <div
              className="skeleton-block"
              style={{ width: "220px", height: "14px", marginBottom: "28px" }}
            />
            <div className="pdp-split">
              <div
                className="skeleton-block"
                style={{ aspectRatio: "4 / 5", width: "100%" }}
              />
              <div style={{ display: "grid", gap: "20px", alignContent: "start" }}>
                <div
                  className="skeleton-block"
                  style={{ width: "75%", height: "42px" }}
                />
                <div
                  className="skeleton-block"
                  style={{ width: "120px", height: "28px" }}
                />
                <div
                  className="skeleton-block"
                  style={{ width: "100%", height: "72px" }}
                />
                <div
                  className="skeleton-block"
                  style={{ width: "100%", height: "92px" }}
                />
                <div
                  className="skeleton-block"
                  style={{ width: "100%", height: "50px" }}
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
