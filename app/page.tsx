import Link from "next/link";
import { ArrowUpRight, Shirt } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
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
              <h1 className="sf-display">Select University</h1>
              <p className="landing-sub">
                เลือกมหาวิทยาลัยเพื่อชมคอลเลกชันเสื้อเจอร์ซีย์พรีออเดอร์พร้อมบริการสกรีนชื่อและหมายเลข
              </p>
            </div>

            <div className="landing-bar">
              <p className="landing-bar-label" id="university-list-label">
                Universities
              </p>
              <span className="sf-count">
                {String(universities.length).padStart(2, "0")}
              </span>
            </div>

            {universities.length === 0 ? (
              <div className="state">
                <span className="state-mark" aria-hidden="true">
                  <Shirt size={20} strokeWidth={1.5} />
                </span>
                <h2>ยังไม่มีมหาวิทยาลัยที่เปิดรับพรีออเดอร์</h2>
                <p>กรุณากลับมาตรวจสอบอีกครั้งเมื่อเปิดรอบพรีออเดอร์</p>
              </div>
            ) : (
              <div
                className="uni-index"
                role="group"
                aria-labelledby="university-list-label"
              >
                {universities.map((university, index) => (
                  <Link
                    className="uni-row"
                    key={university.id}
                    href={`/shop/${university.slug}`}
                    aria-label={`${university.nameEn} (${university.nameTh})`}
                  >
                    <span className="uni-row-num" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>

                    <span className="uni-row-body">
                      <span className="uni-row-en">{university.nameEn}</span>
                      <span className="uni-row-th">{university.nameTh}</span>
                    </span>

                    <span className="uni-row-action" aria-hidden="true">
                      <span className="uni-row-action-label">Explore</span>
                      <ArrowUpRight size={18} strokeWidth={1.5} />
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
