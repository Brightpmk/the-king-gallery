import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function CollectionCatalogLoading() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main" aria-busy="true">
        <span className="sr-only">กำลังโหลดคอลเลกชัน...</span>
        <div className="content-container">
          <section className="step-section">
            <div style={{ display: "grid", gap: "10px", marginBottom: "24px" }}>
              <div className="skeleton-block" style={{ width: "120px", height: "12px" }} />
              <div className="skeleton-block" style={{ width: "min(320px, 80%)", height: "36px" }} />
            </div>
            <div className="product-grid">
              {[0, 1, 2].map((key) => (
                <div key={key} style={{ display: "grid", gap: "10px" }}>
                  <div
                    className="skeleton-block"
                    style={{ aspectRatio: "4 / 3", width: "100%" }}
                  />
                  <div className="skeleton-block" style={{ width: "60%", height: "18px" }} />
                  <div className="skeleton-block" style={{ width: "35%", height: "16px" }} />
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
