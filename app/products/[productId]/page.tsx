import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FlagshipFrame } from "@/components/flagship/FlagshipFrame";
import { KgFooter } from "@/components/flagship/KgFooter";
import { KgGallery } from "@/components/flagship/KgGallery";
import { KgHeader } from "@/components/flagship/KgHeader";
import { KgPurchase } from "@/components/flagship/KgPurchase";
import { displayTitle } from "@/lib/storefront/display";
import {
  getStoreCollection,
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
    title: `${displayTitle(view.product.name)} (${displayTitle(view.product.color)}) — ${view.collection.name}`,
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
  const siblings = await getStoreCollection(university.slug, collection.slug);
  const colourways = (siblings?.products ?? []).map((item) => ({
    productId: item.productId,
    colour: item.color,
    image: item.coverImageUrl,
    current: item.productId === product.productId
  }));

  return (
    <FlagshipFrame>
      <KgHeader activeSlug={university.slug} />

      <main id="main-content" className="kg-main">
        <div className="kg-pdp">
          <KgGallery
            images={product.images}
            alt={`${displayTitle(product.name)} in ${displayTitle(product.color)}`}
          />
          <KgPurchase view={view} rules={rules} colourways={colourways} />
        </div>
      </main>

      <KgFooter />
    </FlagshipFrame>
  );
}
