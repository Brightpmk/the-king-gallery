import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function RootLoading() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main" aria-busy="true">
        <span className="kg-loading-rule" aria-hidden="true" />
        <span className="sr-only">กำลังโหลดแคตตาล็อก...</span>
        <div className="content-container">
          <section className="catalog-page-section">
            <div className="home-hero-inner" style={{ padding: "32px 0" }}>
              <div style={{ display: "grid", gap: "16px", alignContent: "center" }}>
                <div
                  className="skeleton-block"
                  style={{ width: "min(340px, 85%)", height: "54px" }}
                />
                <div
                  className="skeleton-block"
                  style={{ width: "min(420px, 95%)", height: "20px" }}
                />
                <div
                  className="skeleton-block"
                  style={{ width: "180px", height: "46px", marginTop: "8px" }}
                />
              </div>
              <div
                className="skeleton-block"
                style={{ aspectRatio: "4 / 5", width: "100%" }}
              />
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
