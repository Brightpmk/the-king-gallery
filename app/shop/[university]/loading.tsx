import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function UniversityCollectionsLoading() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main" aria-busy="true">
        <span className="kg-loading-rule" aria-hidden="true" />
        <span className="sr-only">กำลังโหลดข้อมูลมหาวิทยาลัย...</span>
        <div className="content-container">
          <section className="catalog-page-section">
            <div style={{ display: "grid", gap: "12px", marginBottom: "32px" }}>
              <div
                className="skeleton-block"
                style={{ width: "120px", height: "14px" }}
              />
              <div
                className="skeleton-block"
                style={{ width: "min(320px, 80%)", height: "48px" }}
              />
            </div>
            <div className="atelier-grid">
              {[0, 1, 2].map((key) => (
                <div key={key} style={{ display: "grid", gap: "12px" }}>
                  <div
                    className="skeleton-block"
                    style={{ aspectRatio: "4 / 5", width: "100%" }}
                  />
                  <div
                    className="skeleton-block"
                    style={{ width: "65%", height: "18px" }}
                  />
                  <div
                    className="skeleton-block"
                    style={{ width: "35%", height: "16px" }}
                  />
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
