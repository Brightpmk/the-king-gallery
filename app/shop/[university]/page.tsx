import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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
                <p className="eyebrow">{university.nameEn}</p>
                <h1 id="uni-heading" className="display-lg">
                  Select a <span className="serif-accent">collection</span>
                </h1>
                <p className="body-sm flush-bottom">{university.nameTh}</p>
              </div>
              <p className="eyebrow">
                {collections.length}{" "}
                {collections.length === 1 ? "collection" : "collections"}
              </p>
            </div>

            {collections.length === 0 ? (
              <div className="state">
                <span className="state-mark" aria-hidden="true">
                  ◇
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
              <div className="collection-grid">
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
                        <span className="product-tag">
                          {col.purchasable ? "Open" : "ปิดรับพรีออเดอร์"}
                        </span>
                        <StoreImage
                          src={col.coverImageUrl}
                          alt={col.name}
                          sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
                          priority={index < 2}
                          fit={col.coverImageFit}
                          autoAspect={isAutoCover}
                          placeholderLabel={col.name}
                        />
                      </div>

                      <div className="collection-card-info">
                        <div className="collection-card-copy">
                          <h2 className="product-card-name">{col.name}</h2>
                          {col.description ? (
                            <p className="product-card-color">
                              {col.description}
                            </p>
                          ) : null}
                        </div>
                        <span className="uni-card-go" aria-hidden="true">
                          →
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
