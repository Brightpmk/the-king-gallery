import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function CollectionCatalogLoading() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main" aria-busy="true">
        <span className="sr-only">กำลังโหลดคอลเลกชัน...</span>
        <section className="editorial-banner">
          <div className="container" style={{ display: "grid", gap: "12px" }}>
            <div className="skeleton-block" style={{ width: "140px", height: "14px" }} />
            <div className="skeleton-block" style={{ width: "min(360px, 80%)", height: "40px" }} />
          </div>
        </section>

        <section className="editorial-section">
          <div className="container product-catalog-grid">
            {[0, 1, 2].map((key) => (
              <div key={key} style={{ display: "grid", gap: "12px" }}>
                <div
                  className="skeleton-block"
                  style={{ aspectRatio: "4 / 5", width: "100%" }}
                />
                <div className="skeleton-block" style={{ width: "65%", height: "22px" }} />
                <div className="skeleton-block" style={{ width: "40%", height: "16px" }} />
              </div>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
