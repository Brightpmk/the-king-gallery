import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Lock, Shirt } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { StoreImage } from "@/components/StoreImage";
import { CampusSwitchNotice } from "@/components/storefront/CampusSwitchNotice";
import { SizeChartModal } from "@/components/storefront/SizeChartModal";
import { formatThb } from "@/lib/format";
import { getStoreCollection } from "@/lib/server/services/storefront-service";

type PageProps = {
  params: Promise<{ university: string; collection: string }>;
};

export async function generateMetadata({
  params
}: PageProps): Promise<Metadata> {
  const { university, collection } = await params;
  const view = await getStoreCollection(university, collection);
  if (!view) {
    notFound();
  }
  return {
    title: `${view.collection.name} — ${view.university.nameEn}`,
    description:
      view.collection.description ??
      `คอลเลกชัน ${view.collection.name} ประจำ ${view.university.nameTh}`
  };
}

function summarizeAvailableSizes(sizes: readonly string[]): string {
  if (sizes.length === 0) return "";
  if (sizes.length <= 4) return sizes.join(" · ");
  return `${sizes[0]} – ${sizes[sizes.length - 1]} (${sizes.length} ไซส์)`;
}

export default async function CollectionPage({ params }: PageProps) {
  const { university: uniSlug, collection: colSlug } = await params;
  const view = await getStoreCollection(uniSlug, colSlug);
  if (!view) {
    notFound();
  }

  const { university, collection, siblings, sizeSurcharges, products } = view;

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
            <Link
              href={`/shop/${university.slug}`}
              className="store-breadcrumb-link"
            >
              {university.nameEn}
            </Link>
            <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
            <span className="store-breadcrumb-current">{collection.name}</span>
          </nav>
        </div>

        {siblings.length > 1 ? (
          <nav
            className="collection-switcher-bar"
            aria-label="สลับคอลเลกชันภายในมหาวิทยาลัย"
          >
            <div className="container collection-switcher-scroll">
              {siblings.map((sib) => {
                const isCurrent = sib.slug === collection.slug;
                return (
                  <Link
                    key={sib.slug}
                    href={`/shop/${university.slug}/${sib.slug}`}
                    className="collection-tab"
                    aria-current={isCurrent ? "page" : undefined}
                  >
                    <span>{sib.name}</span>
                    {!sib.purchasable ? (
                      <Lock size={11} strokeWidth={1.75} aria-hidden="true" />
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </nav>
        ) : null}

        <CampusSwitchNotice viewingUniversity={university} />

        <section className="editorial-banner" aria-labelledby="collection-heading">
          <div className="container editorial-banner-grid">
            <div className="editorial-banner-copy">
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
                <span className="eyebrow">{university.nameEn}</span>
                {collection.purchasable ? (
                  <span className="status-pill status-pill-open">
                    เปิดรับพรีออเดอร์
                  </span>
                ) : (
                  <span className="status-pill status-pill-closed">
                    <Lock size={12} strokeWidth={1.75} aria-hidden="true" />
                    <span>ปิดรับพรีออเดอร์</span>
                  </span>
                )}
              </div>

              <h1 id="collection-heading" className="display-lg">
                {collection.name}
              </h1>

              {collection.description ? (
                <p className="th-body flush-bottom">{collection.description}</p>
              ) : null}
            </div>
          </div>
        </section>

        <section className="editorial-section" aria-label="รายการเสื้อในคอลเลกชัน">
          <div className="container">
            {!collection.purchasable ? (
              <div
                className="store-notice store-notice-warn"
                role="status"
                style={{ marginBottom: "24px" }}
              >
                <Lock
                  size={18}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  style={{ flexShrink: 0, marginTop: "2px" }}
                />
                <div>
                  <p className="th-label flush-bottom">
                    คอลเลกชันนี้ปิดรับพรีออเดอร์แล้ว
                  </p>
                  <p className="th-helper flush-bottom">
                    แสดงรายการเพื่อการอ้างอิงเท่านั้น ไม่สามารถเพิ่มสินค้าลงตะกร้าได้
                  </p>
                </div>
              </div>
            ) : null}

            <div className="catalog-toolbar">
              <p className="caption flush-bottom">
                {products.length} ดีไซน์ — รวมสกรีนชื่อและหมายเลขทุกตัว
              </p>

              <SizeChartModal
                collectionName={collection.name}
                sizeChartImageUrl={collection.sizeChartImageUrl}
                sizeSurcharges={sizeSurcharges}
              />
            </div>

            {products.length === 0 ? (
              <div className="store-empty-box">
                <Shirt size={28} strokeWidth={1.5} aria-hidden="true" />
                <h2 className="display-md">ยังไม่มีสินค้าในคอลเลกชันนี้</h2>
                <p className="th-body flush-bottom">
                  กรุณาเลือกชมคอลเลกชันอื่นของ {university.nameTh}
                </p>
                <Link
                  href={`/shop/${university.slug}`}
                  className="btn-secondary th-cta"
                >
                  กลับไปหน้ารวมคอลเลกชัน
                </Link>
              </div>
            ) : (
              <div className="product-catalog-grid">
                {products.map((product, index) => (
                  <Link
                    key={product.productId}
                    href={`/products/${encodeURIComponent(product.productId)}`}
                    className="product-card"
                  >
                    <div className="product-card-media">
                      <StoreImage
                        src={product.coverImageUrl}
                        alt={`${product.name} — ${product.color}`}
                        sizes="(min-width: 1024px) 360px, (min-width: 640px) 48vw, 100vw"
                        priority={index < 2}
                        fit="cover"
                        placeholderLabel={product.name}
                      />
                    </div>

                    <div className="product-card-info">
                      <div className="product-card-top">
                        <span className="product-card-color">
                          {product.color}
                        </span>
                        <span className="product-card-price">
                          {product.hasSizeSurcharge
                            ? `เริ่มต้น ${formatThb(product.fromPriceThb)}`
                            : formatThb(product.fromPriceThb)}
                        </span>
                      </div>

                      <h2 className="product-card-title">{product.name}</h2>

                      <span className="product-card-sizes">
                        ไซส์ {summarizeAvailableSizes(product.availableSizes)}
                      </span>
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
