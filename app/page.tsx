import Link from "next/link";
import { ArrowRight, Building2 } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { StoreImage } from "@/components/StoreImage";
import { BRAND } from "@/lib/domain/brand";
import { formatIndex } from "@/lib/format";
import { getStoreHome } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { universities } = await getStoreHome();

  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        {/* Editorial Hero */}
        <section className="atelier-hero" aria-labelledby="hero-heading">
          <div className="container">
            <div className="atelier-hero-grid">
              <div className="hero-stack">
                <div className="atelier-hero-kicker">
                  <span className="atelier-hero-rule" aria-hidden="true" />
                  <p className="eyebrow">Monochrome Pre-Order Atelier</p>
                </div>

                <h1 id="hero-heading" className="display-xl">
                  {BRAND.name}
                </h1>

                <div className="hero-subcopy">
                  <p className="th-body flush-bottom">
                    เสื้อเจอร์ซีย์พรีออเดอร์ประจำมหาวิทยาลัยในดีไซน์ขาว-ดำระดับเอ็กซ์คลูซีฟ
                    รังสรรค์ขึ้นเฉพาะบุคคลด้วยชื่อและหมายเลขสกรีนสำหรับเสื้อทุกตัว
                  </p>
                </div>

                <div className="atelier-hero-actions">
                  <a href="#universities" className="btn-primary th-cta">
                    <span>เลือกมหาวิทยาลัย</span>
                    <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
                  </a>
                  <Link href="/tracking" className="btn-secondary th-cta">
                    <span>ติดตามคำสั่งซื้อ</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Contrasting Luxury Editorial Band */}
        <section
          className="surface-contrast atelier-Promise-strip"
          aria-label="จุดเด่นของบริการพรีออเดอร์"
        >
          <div className="container">
            <div className="atelier-promise-grid">
              <div className="atelier-promise-item">
                <span className="atelier-promise-num">01</span>
                <div>
                  <p className="th-label flush-bottom">Made-to-Order Pre-Order</p>
                  <p className="th-helper flush-bottom">
                    ผลิตตามคำสั่งซื้อทุกตัว รองรับไซส์ตั้งแต่ XS ถึง 10XL
                  </p>
                </div>
              </div>

              <div className="atelier-promise-item">
                <span className="atelier-promise-num">02</span>
                <div>
                  <p className="th-label flush-bottom">
                    Personal Name &amp; Number
                  </p>
                  <p className="th-helper flush-bottom">
                    รวมบริการสกรีนชื่อและหมายเลขเฉพาะบุคคลในราคาเสื้อทุกตัว
                  </p>
                </div>
              </div>

              <div className="atelier-promise-item">
                <span className="atelier-promise-num">03</span>
                <div>
                  <p className="th-label flush-bottom">
                    Campus Pickup or Delivery
                  </p>
                  <p className="th-helper flush-bottom">
                    เลือกรับฟรีที่จุดนัดรับมหาวิทยาลัย หรือจัดส่งถึงบ้านทั่วประเทศ
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Dynamic University Selection */}
        <section
          id="universities"
          className="editorial-section"
          aria-labelledby="universities-heading"
        >
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Select Your Campus</p>
              <h2 id="universities-heading" className="display-lg">
                เลือกมหาวิทยาลัยของคุณ
              </h2>
              <p className="th-helper flush-bottom">
                เลือกมหาวิทยาลัยเพื่อชมคอลเลกชันที่เปิดรับพรีออเดอร์ในขณะนี้
              </p>
            </div>

            {universities.length === 0 ? (
              <div className="store-empty-box">
                <Building2 size={28} strokeWidth={1.5} aria-hidden="true" />
                <h3 className="display-md">เตรียมพบกับคอลเลกชันเร็วๆ นี้</h3>
                <p className="th-body flush-bottom">
                  ขณะนี้ยังไม่มีมหาวิทยาลัยที่เปิดแสดงบนหน้าร้าน
                  กรุณาติดตามประกาศเปิดรับพรีออเดอร์รอบถัดไป
                </p>
              </div>
            ) : (
              <div className="campus-showcase-grid">
                {universities.map((uni, index) => (
                  <Link
                    key={uni.id}
                    href={`/shop/${uni.slug}`}
                    className="campus-card"
                  >
                    <div className="campus-card-media">
                      <StoreImage
                        src={uni.coverImageUrl}
                        alt={`${uni.nameTh} (${uni.nameEn})`}
                        sizes="(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw"
                        priority={index < 3}
                        fit="cover"
                        placeholderLabel={uni.nameEn}
                      />

                      {uni.logoUrl ? (
                        <div className="campus-logo-badge">
                          <StoreImage
                            src={uni.logoUrl}
                            alt={`ตราสัญลักษณ์ ${uni.nameTh}`}
                            sizes="52px"
                            fit="contain"
                          />
                        </div>
                      ) : null}
                    </div>

                    <div className="campus-card-body">
                      <div style={{ display: "grid", gap: "6px" }}>
                        <div className="campus-card-head">
                          <span className="campus-card-index">
                            CAMPUS {formatIndex(index + 1)}
                          </span>
                        </div>
                        <h3 className="university-name-en">{uni.nameEn}</h3>
                        <p className="university-name-th">{uni.nameTh}</p>
                      </div>

                      <div className="campus-card-cta th-cta">
                        <span>เลือกชมคอลเลกชัน</span>
                        <ArrowRight
                          size={16}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </div>
                    </div>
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
