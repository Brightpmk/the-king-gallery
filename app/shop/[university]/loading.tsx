import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function UniversityCollectionsLoading() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main" aria-busy="true">
        <span className="sr-only">กำลังโหลดข้อมูลมหาวิทยาลัย...</span>
        <div className="content-container">
          <section className="step-section">
            <div style={{ display: "grid", gap: "10px", marginBottom: "24px" }}>
              <div className="skeleton-block" style={{ width: "110px", height: "12px" }} />
              <div className="skeleton-block" style={{ width: "min(300px, 80%)", height: "36px" }} />
            </div>
            <div className="collection-grid">
              {[0, 1].map((key) => (
                <div
                  key={key}
                  className="skeleton-block"
                  style={{ aspectRatio: "16 / 10", width: "100%" }}
                />
              ))}
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
