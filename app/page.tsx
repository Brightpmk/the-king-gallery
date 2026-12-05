import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { BRAND } from "@/lib/domain/brand";

const UPCOMING_CAMPUSES = [
  {
    code: "KMUTT",
    nameEn: "Bangmod",
    nameTh: "พระจอมเกล้าธนบุรี (บางมด)"
  },
  {
    code: "KMITL",
    nameEn: "Ladkrabang",
    nameTh: "พระจอมเกล้าลาดกระบัง"
  },
  {
    code: "KMUTNB",
    nameEn: "North Bangkok",
    nameTh: "พระจอมเกล้าพระนครเหนือ"
  }
] as const;

export default function HomePage() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <section className="hero-section" aria-labelledby="hero-heading">
          <div className="container">
            <div className="hero-stack">
              <p className="eyebrow">Monochrome Editorial Pre-Order</p>
              <h1 id="hero-heading" className="display-xl">
                {BRAND.name}
              </h1>
              <hr className="hero-divider" />
              <div className="hero-subcopy">
                <p className="th-body flush-bottom">
                  เสื้อเจอร์ซีย์พรีออเดอร์ประจำมหาวิทยาลัยในสไตล์ขาว-ดำเรียบหรู
                  พร้อมสกรีนชื่อและหมายเลขเฉพาะบุคคลสำหรับทุกตัว
                </p>
                <p className="caption flush-bottom">
                  Application foundation verified — catalog and ordering launch in upcoming phases.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          className="pillars-section surface-light"
          aria-labelledby="campuses-heading"
        >
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Universities</p>
              <h2 id="campuses-heading" className="display-lg">
                Selected Campuses
              </h2>
              <p className="th-helper flush-bottom">
                มหาวิทยาลัยเริ่มต้นที่จะเปิดรับพรีออเดอร์ผ่านระบบแคตตาล็อกแบบไดนามิก
              </p>
            </div>

            <div className="university-grid">
              {UPCOMING_CAMPUSES.map((campus) => (
                <article key={campus.code} className="university-card">
                  <div className="university-card-meta">
                    <span className="university-code">{campus.code}</span>
                    <span className="university-status th-helper">
                      เตรียมเปิดรับพรีออเดอร์
                    </span>
                  </div>
                  <h3 className="university-name-en">{campus.nameEn}</h3>
                  <p className="university-name-th">{campus.nameTh}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
