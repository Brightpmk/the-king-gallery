import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Shirt } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { StoreImage } from "@/components/StoreImage";
import { CampusSwitchNotice } from "@/components/storefront/CampusSwitchNotice";
import { StoreStepProgress } from "@/components/storefront/StoreStepProgress";
import { getCssAspectRatio } from "@/lib/domain/catalog";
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
    description: `คอลเลกชันเสื้อเจอร์ซีย์พรีออเดอร์ประจำ ${view.university.nameTh}`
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
      <SiteHeader
        universityLabel={university.nameEn}
        universitySlug={university.slug}
        universityTitle={`${university.nameEn} (${university.nameTh})`}
      />

      <main id="main-content" className="site-main">
        <div className="content-container">
          <section className="step-section" aria-labelledby="uni-heading">
            <StoreStepProgress
              current="collection"
              universitySlug={university.slug}
            />

            <CampusSwitchNotice viewingUniversity={university} />

            <div className="section-head">
              <div className="section-head-text">
                <h1 id="uni-heading" className="sf-heading">
                  {university.nameEn}
                </h1>
                <p className="sf-lede">{university.nameTh}</p>
              </div>
              <p className="sf-count">
                {collections.length}{" "}
                {collections.length === 1 ? "Collection" : "Collections"}
              </p>
            </div>

            {collections.length === 0 ? (
              <div className="state">
                <span className="state-mark" aria-hidden="true">
                  <Shirt size={20} strokeWidth={1.5} />
                </span>
                <h2>ยังไม่มีคอลเลกชันที่เปิดแสดง</h2>
                <p>
                  ขณะนี้ยังไม่มีคอลเลกชันสำหรับ {university.nameTh}{" "}
                  กรุณากลับมาตรวจสอบอีกครั้ง
                </p>
                <Link href="/" className="btn btn-secondary btn-sm is-thai">
                  เลือกมหาวิทยาลัยอื่น
                </Link>
              </div>
            ) : (
              <div
                className="collection-grid"
                data-count={collections.length >= 3 ? "many" : "few"}
              >
                {collections.map((col, index) => {
                  const isAutoCover = col.coverImageAspectRatio === "auto";
                  const coverCssRatio = getCssAspectRatio(
                    col.coverImageAspectRatio
                  );
                  return (
                    <Link
                      key={col.id}
                      href={`/shop/${university.slug}/${col.slug}`}
                      className="collection-card"
                      data-closed={col.purchasable ? "false" : "true"}
                    >
                      <div
                        className="collection-card-media"
                        data-ratio={col.coverImageAspectRatio}
                        data-has-image={col.coverImageUrl ? "true" : "false"}
                        style={
                          coverCssRatio
                            ? { aspectRatio: coverCssRatio }
                            : undefined
                        }
                      >
                        <span
                          className="product-tag"
                          data-status={col.purchasable ? "open" : "closed"}
                        >
                          {col.purchasable
                            ? "Pre-order Open"
                            : "ปิดรับพรีออเดอร์"}
                        </span>
                        <StoreImage
                          src={col.coverImageUrl}
                          alt={col.name}
                          sizes="(min-width: 1200px) 440px, (min-width: 720px) 48vw, 100vw"
                          priority={index < 2}
                          fit={col.coverImageFit}
                          autoAspect={isAutoCover}
                          placeholderLabel={col.name}
                        />
                      </div>

                      <div className="collection-card-info">
                        <div className="collection-card-copy">
                          <h2 className="collection-card-title">
                            <span
                              className="collection-card-index"
                              aria-hidden="true"
                            >
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <span>{col.name}</span>
                          </h2>
                          {col.description ? (
                            <p className="collection-card-desc">
                              {col.description}
                            </p>
                          ) : null}
                        </div>
                        <span className="collection-card-go" aria-hidden="true">
                          <ArrowUpRight size={19} strokeWidth={1.5} />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
