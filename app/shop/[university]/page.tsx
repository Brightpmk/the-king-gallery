import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight, FolderKanban, Lock } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { StoreImage } from "@/components/StoreImage";
import { CampusSwitchNotice } from "@/components/storefront/CampusSwitchNotice";
import { getStoreUniversity } from "@/lib/server/services/storefront-service";

type PageProps = {
  params: Promise<{ university: string }>;
};

export async function generateMetadata({
  params
}: PageProps): Promise<Metadata> {
  const { university: slug } = await params;
  const view = await getStoreUniversity(slug);
  if (!view) {
    notFound();
  }
  return {
    title: `${view.university.nameEn} (${view.university.nameTh})`,
    description: `เลือกชมคอลเลกชันเสื้อเจอร์ซีย์พรีออเดอร์ประจำ ${view.university.nameTh}`
  };
}

export default async function UniversityPage({ params }: PageProps) {
  const { university: slug } = await params;
  const view = await getStoreUniversity(slug);
  if (!view) {
    notFound();
  }

  const { university, collections } = view;

  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <div className="container">
          <nav className="store-breadcrumb" aria-label="เส้นทางนำทาง">
            <Link href="/" className="store-breadcrumb-link">
              หน้าหลัก
            </Link>
            <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
            <span className="store-breadcrumb-current">
              {university.nameEn}
            </span>
          </nav>
        </div>

        <CampusSwitchNotice viewingUniversity={university} />

        <section className="editorial-banner" aria-labelledby="uni-heading">
          <div className="container editorial-banner-grid">
            <div className="editorial-banner-copy">
              <div className="uni-hero-identity">
                {university.logoUrl ? (
                  <div className="uni-hero-emblem">
                    <StoreImage
                      src={university.logoUrl}
                      alt={`โลโก้ ${university.nameTh}`}
                      sizes="60px"
                      fit="contain"
                    />
                  </div>
                ) : null}

                <div>
                  <p className="eyebrow">University Edition</p>
                  <h1 id="uni-heading" className="display-lg">
                    {university.nameEn}
                  </h1>
                </div>
              </div>

              <p className="th-body flush-bottom">
                {university.nameTh} — สามารถเลือกสั่งซื้อรวมหลายคอลเลกชันภายในมหาวิทยาลัยเดียวกันได้ในตะกร้าเดียว
              </p>
            </div>
          </div>
        </section>

        <section
          className="editorial-section"
          aria-labelledby="collections-heading"
        >
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Collections ({collections.length})</p>
              <h2 id="collections-heading" className="display-md">
                คอลเลกชันประจำมหาวิทยาลัย
              </h2>
            </div>

            {collections.length === 0 ? (
              <div className="store-empty-box">
                <FolderKanban size={28} strokeWidth={1.5} aria-hidden="true" />
                <h3 className="display-md">ยังไม่มีคอลเลกชันที่เปิดแสดง</h3>
                <p className="th-body flush-bottom">
                  ขณะนี้ยังไม่มีคอลเลกชันสำหรับ {university.nameTh}{" "}
                  กรุณาติดตามการอัปเดตเร็วๆ นี้
                </p>
                <Link href="/" className="btn-secondary th-cta">
                  ดูมหาวิทยาลัยอื่น
                </Link>
              </div>
            ) : (
              <div className="collection-showcase-grid">
                {collections.map((col, index) => (
                  <Link
                    key={col.id}
                    href={`/shop/${university.slug}/${col.slug}`}
                    className="collection-card"
                    data-closed={col.purchasable ? "false" : "true"}
                  >
                    <div className="collection-card-media">
                      <div className="collection-card-status">
                        {col.purchasable ? (
                          <span className="status-pill status-pill-open">
                            เปิดรับพรีออเดอร์
                          </span>
                        ) : (
                          <span className="status-pill status-pill-closed">
                            <Lock
                              size={12}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span>ปิดรับพรีออเดอร์</span>
                          </span>
                        )}
                      </div>

                      <StoreImage
                        src={col.coverImageUrl}
                        alt={col.name}
                        sizes="(min-width: 640px) 50vw, 100vw"
                        priority={index < 2}
                        fit="cover"
                        placeholderLabel={col.name}
                      />
                    </div>

                    <div className="collection-card-body">
                      <div className="collection-card-copy">
                        <h3 className="university-name-en">{col.name}</h3>
                        {col.description ? (
                          <p className="th-helper flush-bottom">
                            {col.description}
                          </p>
                        ) : null}
                      </div>

                      <div className="campus-card-cta th-cta">
                        <span>
                          {col.purchasable
                            ? "เลือกชมสินค้าในคอลเลกชัน"
                            : "ดูดีไซน์ในคอลเลกชัน (ปิดรับออเดอร์)"}
                        </span>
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
