import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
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
            <Link
              href={`/shop/${university.slug}/${collection.slug}`}
              className="store-breadcrumb-link"
            >
              {collection.name}
            </Link>
            <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
            <span className="store-breadcrumb-current">
              {product.name} ({product.color})
            </span>
          </nav>
        </div>

        <section className="pdp-section" aria-label="รายละเอียดสินค้า">
          <div className="container pdp-layout">
            <ProductGallery
              images={product.images}
              productName={product.name}
              color={product.color}
            />

            <ProductPurchasePanel view={view} rules={rules} />
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
