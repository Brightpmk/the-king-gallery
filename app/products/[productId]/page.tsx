import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FlagshipFrame } from "@/components/flagship/FlagshipFrame";
import { KgCampusNotice } from "@/components/flagship/KgCampusNotice";
import { KgFooter } from "@/components/flagship/KgFooter";
import { KgGallery } from "@/components/flagship/KgGallery";
import { KgHeader } from "@/components/flagship/KgHeader";
import { KgProductCard } from "@/components/flagship/KgProductCard";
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

  const { university, collection, product, sizeSurcharges } = view;
  const siblings = await getStoreCollection(university.slug, collection.slug);
  const siblingProducts = siblings?.products ?? [];
  const colourways = siblingProducts.map((item) => ({
    productId: item.productId,
    name: item.name,
    colour: item.color,
    image: item.coverImageUrl,
    current: item.productId === product.productId
  }));
  const moreInCollection = siblingProducts.filter(
    (item) => item.productId !== product.productId
  );

  return (
    <FlagshipFrame>
      <KgHeader activeSlug={university.slug} />

      <main id="main-content" className="kg-main">
        <KgCampusNotice
          viewing={{ id: university.id, nameEn: displayTitle(university.nameEn) }}
        />

        <div className="kg-pdp">
          <KgGallery
            images={product.images}
            alt={`${displayTitle(product.name)} in ${displayTitle(product.color)}`}
          />
          <KgPurchase view={view} rules={rules} colourways={colourways} />
        </div>

        {moreInCollection.length > 0 ? (
          <section className="kg-section" aria-labelledby="more-collection-title">
            <header className="kg-section-head">
              <h2 id="more-collection-title" className="kg-display kg-section-title">
                More from {collection.name}
              </h2>
              <Link
                href={`/shop/${university.slug}/${collection.slug}`}
                className="kg-link"
              >
                View all
              </Link>
            </header>

            <ul
              className="kg-grid kg-grid-related"
              data-count={Math.min(moreInCollection.length, 4)}
            >
              {moreInCollection.map((item) => (
                <li key={item.productId}>
                  <KgProductCard
                    fromPriceThb={item.fromPriceThb}
                    purchasable={collection.purchasable}
                    rules={rules}
                    sizes="(min-width: 1024px) 22vw, (min-width: 720px) 31vw, 48vw"
                    target={{
                      university: {
                        id: university.id,
                        slug: university.slug,
                        nameTh: university.nameTh,
                        nameEn: university.nameEn
                      },
                      collection: {
                        id: collection.id,
                        slug: collection.slug,
                        name: collection.name
                      },
                      product: {
                        productId: item.productId,
                        name: item.name,
                        color: item.color,
                        basePriceThb: item.basePriceThb,
                        availableSizes: item.availableSizes,
                        coverImageUrl: item.coverImageUrl
                      },
                      sizeSurcharges
                    }}
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>

      <KgFooter />
    </FlagshipFrame>
  );
}
