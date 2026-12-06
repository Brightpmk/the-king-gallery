import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function RootLoading() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main" aria-busy="true">
        <span className="sr-only">กำลังโหลดข้อมูล...</span>
        <section className="landing">
          <div className="landing-inner">
            <div className="landing-head" style={{ display: "grid", gap: "12px" }}>
              <div className="skeleton-block" style={{ width: "120px", height: "12px" }} />
              <div className="skeleton-block" style={{ width: "min(360px, 85%)", height: "54px" }} />
              <div className="skeleton-block" style={{ width: "min(420px, 95%)", height: "18px" }} />
            </div>
            <div className="landing-rule" />
            <div className="uni-list">
              {[0, 1, 2].map((key) => (
                <div key={key} className="skeleton-block" style={{ height: "92px" }} />
              ))}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
