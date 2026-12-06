import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function UniversityCollectionsLoading() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main" aria-busy="true">
        <span className="sr-only">กำลังโหลดข้อมูลมหาวิทยาลัย...</span>
        <section className="editorial-banner">
          <div className="container" style={{ display: "grid", gap: "12px" }}>
            <div className="skeleton-block" style={{ width: "130px", height: "14px" }} />
            <div className="skeleton-block" style={{ width: "min(340px, 80%)", height: "42px" }} />
          </div>
        </section>

        <section className="editorial-section">
          <div className="container collection-showcase-grid">
            {[0, 1].map((key) => (
              <div
                key={key}
                className="skeleton-block"
                style={{ aspectRatio: "4 / 3", width: "100%" }}
              />
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
