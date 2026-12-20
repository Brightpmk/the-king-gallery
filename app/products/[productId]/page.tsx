import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailAtelier } from "@/components/storefront/ProductDetailAtelier";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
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
    title: `${view.product.name} — ${view.collection.name} (${view.university.nameEn})`,
    description:
      view.product.description ??
      `${view.product.name} สี ${view.product.color} คอลเลกชัน ${view.collection.name} ประจำ ${view.university.nameTh}`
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

  return (
    <StorefrontShell activeUniversitySlug={view.university.slug}>
      <ProductDetailAtelier
        key={view.product.productId}
        view={view}
        rules={rules}
      />
    </StorefrontShell>
  );
}
