import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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
  return `${sizes[0]}–${sizes[sizes.length - 1]}`;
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
      <SiteHeader
        universityLabel={university.nameEn}
        universityTitle={`${university.nameEn} (${university.nameTh})`}
      />

      <main id="main-content" className="site-main">
        <div className="content-container">
          <section className="step-section" id="shop" aria-labelledby="collection-heading">
            <Link className="detail-back" href={`/shop/${university.slug}`}>
              ← {university.nameEn}
            </Link>

            {siblings.length > 1 ? (
              <nav className="progress" aria-label="Collections">
                <div className="progress-rail">
                  {siblings.map((sib) => {
                    const isCurrent = sib.slug === collection.slug;
                    return (
                      <Link
                        key={sib.slug}
                        href={`/shop/${university.slug}/${sib.slug}`}
                        className="progress-step"
                        aria-current={isCurrent ? "page" : undefined}
                      >
                        {sib.name}
                        {!sib.purchasable ? " · Closed" : ""}
                      </Link>
                    );
                  })}
                </div>
                <div className="progress-track" />
              </nav>
            ) : null}

            <CampusSwitchNotice viewingUniversity={university} />

            <div className="section-head">
              <div className="section-head-text">
                <p className="eyebrow">{university.nameEn}</p>
                <h1 id="collection-heading" className="display-lg">
                  {collection.name}
                </h1>
                {collection.description ? (
                  <p className="body-sm flush-bottom">
                    {collection.description}
                  </p>
                ) : null}
              </div>

              <div className="section-head-actions">
                <SizeChartModal
                  collectionName={collection.name}
                  sizeChartImageUrl={collection.sizeChartImageUrl}
                  sizeSurcharges={sizeSurcharges}
                />
              </div>
            </div>

            {!collection.purchasable ? (
              <div
                className="form-notice is-warn"
                role="status"
                style={{ marginBottom: "20px" }}
              >
                <p className="th-helper flush-bottom">
                  คอลเลกชันนี้ปิดรับพรีออเดอร์แล้ว แสดงสินค้าเพื่อการอ้างอิงเท่านั้น ไม่สามารถเพิ่มลงตะกร้าได้
                </p>
              </div>
            ) : null}

            {products.length === 0 ? (
              <div className="state">
                <span className="state-mark" aria-hidden="true">
                  ◇
                </span>
                <h2>ยังไม่มีสินค้าในคอลเลกชันนี้</h2>
                <p>กรุณาเลือกชมคอลเลกชันอื่นของ {university.nameTh}</p>
                <Link
                  href={`/shop/${university.slug}`}
                  className="btn btn-secondary btn-sm is-thai"
                >
                  กลับไปหน้ารวมคอลเลกชัน
                </Link>
              </div>
            ) : (
              <div className="product-grid">
                {products.map((product, index) => (
                  <article className="product-card" key={product.productId}>
                    <Link
                      className="product-card-media"
                      href={`/products/${encodeURIComponent(product.productId)}`}
                      aria-label={`View ${product.name} (${product.color})`}
                    >
                      <StoreImage
                        src={product.coverImageUrl}
                        alt={`${product.name} — ${product.color}`}
                        sizes="(min-width: 1024px) 360px, (min-width: 640px) 48vw, 100vw"
                        priority={index < 2}
                        fit="contain"
                        placeholderLabel={product.name}
                      />
                      {!collection.purchasable ? (
                        <span className="product-tag">ปิดรับพรีออเดอร์</span>
                      ) : null}
                    </Link>

                    <div className="product-card-info">
                      <h2 className="product-card-name">
                        <Link
                          className="product-card-link"
                          href={`/products/${encodeURIComponent(product.productId)}`}
                        >
                          {product.name}
                        </Link>
                      </h2>
                      <p className="product-card-color">{product.color}</p>
                      <div className="product-card-price-row">
                        <p className="product-card-price">
                          {product.hasSizeSurcharge
                            ? `เริ่มต้น ${formatThb(product.fromPriceThb)}`
                            : formatThb(product.fromPriceThb)}
                        </p>
                        <span className="product-card-sizes-hint">
                          {summarizeAvailableSizes(product.availableSizes)}
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
