import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function RootLoading() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main" aria-busy="true">
        <span className="sr-only">กำลังโหลดข้อมูล...</span>
        <section className="editorial-banner">
          <div className="container" style={{ display: "grid", gap: "14px" }}>
            <div className="skeleton-block" style={{ width: "160px", height: "14px" }} />
            <div className="skeleton-block" style={{ width: "min(420px, 85%)", height: "44px" }} />
            <div className="skeleton-block" style={{ width: "min(520px, 95%)", height: "20px" }} />
          </div>
        </section>

        <section className="editorial-section">
          <div className="container campus-showcase-grid">
            {[0, 1, 2].map((key) => (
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

