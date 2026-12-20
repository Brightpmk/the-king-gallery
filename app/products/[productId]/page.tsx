import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductGallery } from "@/components/storefront/ProductGallery";
import { ProductPurchasePanel } from "@/components/storefront/ProductPurchasePanel";
import {
  getStoreOrderRules,
  getStoreProduct
} from "@/lib/server/services/storefront-service";

type PageProps = {
  params: Promise<{ productId: string }>;
};

export async function generateMetadata({
  params
}: PageProps): Promise<Metadata> {
  const { productId } = await params;
  const view = await getStoreProduct(decodeURIComponent(productId));
  if (!view) {
    notFound();
  }
  return {
    title: `${view.product.name} (${view.product.color}) — ${view.collection.name}`,
    description:
      view.product.description ??
      `${view.product.name} สี ${view.product.color} คอลเลกชัน ${view.collection.name}`
  };
}

export default async function ProductDetailPage({ params }: PageProps) {
  const { productId } = await params;
  const decodedId = decodeURIComponent(productId);

  const [view, rules] = await Promise.all([
    getStoreProduct(decodedId),
    getStoreOrderRules()
  ]);

  if (!view) {
    notFound();
  }

  const { university, collection, product } = view;

  return (
    <>
      <SiteHeader
        universityLabel={university.nameEn}
        universitySlug={university.slug}
        universityTitle={`${university.nameEn} (${university.nameTh})`}
      />

      <main id="main-content" className="site-main">
        <div className="content-container">
          <section
            className="step-section detail-section"
            aria-label="รายละเอียดสินค้า"
          >
            <Link
              className="detail-back"
              href={`/shop/${university.slug}/${collection.slug}`}
            >
              <ArrowLeft size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>Back to {collection.name}</span>
            </Link>

            <div className="detail-split">
              <ProductGallery
                images={product.images}
                productName={product.name}
                color={product.color}
              />

              <div className="detail-column">
                <ProductPurchasePanel view={view} rules={rules} />
              </div>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
