import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { BRAND } from "@/lib/domain/brand";
import { getStoreHome } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { universities } = await getStoreHome();

  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <section className="landing" id="universities">
          <div className="landing-inner">
            <div className="landing-head">
              <p className="eyebrow">{BRAND.name}</p>
              <h1 className="display-xl">
                Select your
                <br />
                <span className="serif-accent">university</span>
              </h1>
              <p className="lede">
                Pre-order jerseys by university. Choose your university to
                browse available collections.
              </p>
            </div>

            <div className="landing-rule" />
            <p className="eyebrow" id="university-list-label">
              {universities.length}{" "}
              {universities.length === 1 ? "university" : "universities"}
            </p>

            {universities.length === 0 ? (
              <div className="state" style={{ marginTop: "16px" }}>
                <span className="state-mark" aria-hidden="true">
                  ◇
                </span>
                <h2>ยังไม่มีมหาวิทยาลัยที่เปิดรับพรีออเดอร์</h2>
                <p>กรุณากลับมาตรวจสอบอีกครั้งเมื่อเปิดรอบพรีออเดอร์</p>
              </div>
            ) : (
              <div
                className="uni-list"
                role="group"
                aria-labelledby="university-list-label"
              >
                {universities.map((university) => (
                  <Link
                    className="uni-card"
                    key={university.id}
                    href={`/shop/${university.slug}`}
                    aria-label={`${university.nameEn} (${university.nameTh})`}
                  >
                    <span className="uni-card-text">
                      <span className="uni-card-brand">
                        {university.nameEn}
                      </span>
                      <span className="uni-card-thai">{university.nameTh}</span>
                    </span>
                    <span className="uni-card-go" aria-hidden="true">
                      →
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
