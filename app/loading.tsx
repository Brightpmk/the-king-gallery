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
            <div className="landing-head">
              <div
                className="skeleton-block"
                style={{ width: "min(380px, 85%)", height: "58px" }}
              />
              <div
                className="skeleton-block"
                style={{ width: "min(440px, 95%)", height: "20px" }}
              />
            </div>
            <div className="landing-bar">
              <div
                className="skeleton-block"
                style={{ width: "100px", height: "14px" }}
              />
            </div>
            <div className="uni-index">
              {[0, 1, 2].map((key) => (
                <div
                  key={key}
                  style={{
                    padding: "24px 0",
                    borderBottom: "1px solid var(--sf-rule)"
                  }}
                >
                  <div
                    className="skeleton-block"
                    style={{ width: "min(320px, 72%)", height: "34px" }}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
