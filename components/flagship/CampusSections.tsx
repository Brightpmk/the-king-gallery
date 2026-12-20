import Link from "next/link";
import { KgCampusNotice } from "@/components/flagship/KgCampusNotice";
import { KgProductCard } from "@/components/flagship/KgProductCard";
import { KgSizeGuide } from "@/components/flagship/KgSizeGuide";
import { displayTitle, pieceCountLabel } from "@/lib/storefront/display";
import type {
  StoreCollectionView,
  StoreOrderRules,
  StoreUniversity
} from "@/lib/storefront/types";

type CampusIntroProps = {
  university: StoreUniversity;
  collections: StoreCollectionView[];
  /** When set, the page is a single collection and the intro links siblings. */
  current?: StoreCollectionView;
};

function collectionState(view: StoreCollectionView): string {
  if (!view.collection.purchasable) {
    return "Closed";
  }
  return view.products.length > 0 ? pieceCountLabel(view.products.length) : "Soon";
}

export function CampusIntro({ university, collections, current }: CampusIntroProps) {
  const campusName = displayTitle(university.nameEn);
  const title = current ? current.collection.name : campusName;

  return (
    <>
      <KgCampusNotice viewing={{ id: university.id, nameEn: campusName }} />
      <header className="kg-campus-head">
        <div className="kg-campus-titles">
          {current ? (
            <p className="kg-crumb">
              <Link href={`/shop/${university.slug}`}>{campusName}</Link>
              <span className="kg-th">{university.nameTh}</span>
            </p>
          ) : null}
          <h1 className="kg-display kg-campus-title">{title}</h1>
          {current ? (
            current.collection.description ? (
              <p className="kg-campus-sub kg-th">{current.collection.description}</p>
            ) : null
          ) : (
            <p className="kg-campus-sub kg-th">{university.nameTh}</p>
          )}
        </div>

        {collections.length > 1 || (current && collections.length > 0) ? (
          <nav className="kg-index" aria-label={`${campusName} collections`}>
            <ul>
              {collections.map((view) => {
                const isCurrent = current?.collection.id === view.collection.id;
                const href = current
                  ? `/shop/${university.slug}/${view.collection.slug}`
                  : `#${view.collection.slug}`;
                return (
                  <li key={view.collection.id}>
                    <Link
                      href={href}
                      aria-current={isCurrent ? "page" : undefined}
                      scroll={!current ? undefined : true}
                    >
                      <span>{view.collection.name}</span>
                      <span className="kg-index-state">{collectionState(view)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
      </header>
    </>
  );
}

type CollectionSectionProps = {
  view: StoreCollectionView;
  rules: StoreOrderRules;
  /** Omit the collection title when the page heading already names it. */
  showTitle?: boolean;
  priorityCount?: number;
};

export function CollectionSection({
  view,
  rules,
  showTitle = true,
  priorityCount = 0
}: CollectionSectionProps) {
  const { university, collection, products, sizeSurcharges } = view;
  const headingId = `collection-${collection.slug}`;

  return (
    <section
      id={collection.slug}
      className="kg-collection"
      aria-labelledby={showTitle ? headingId : undefined}
      aria-label={showTitle ? undefined : collection.name}
    >
      <header className="kg-collection-head">
        {showTitle ? (
          <div>
            <h2 id={headingId} className="kg-display kg-collection-title">
              {collection.name}
            </h2>
            {collection.description ? (
              <p className="kg-collection-desc kg-th">{collection.description}</p>
            ) : null}
          </div>
        ) : (
          <span />
        )}
        <div className="kg-collection-tools">
          <span className="kg-collection-state">{collectionState(view)}</span>
          <KgSizeGuide
            collectionName={collection.name}
            sizeChartImageUrl={collection.sizeChartImageUrl}
            sizeSurcharges={sizeSurcharges}
          />
        </div>
      </header>

      {products.length === 0 ? (
        <p className="kg-empty kg-th">
          ยังไม่มีสินค้าในคอลเลกชันนี้ กรุณากลับมาตรวจสอบอีกครั้ง
        </p>
      ) : (
        <ul className="kg-grid">
          {products.map((product, index) => (
            <li key={product.productId}>
              <KgProductCard
                fromPriceThb={product.fromPriceThb}
                purchasable={collection.purchasable}
                priority={index < priorityCount}
                rules={rules}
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
                    productId: product.productId,
                    name: product.name,
                    color: product.color,
                    basePriceThb: product.basePriceThb,
                    availableSizes: product.availableSizes,
                    coverImageUrl: product.coverImageUrl
                  },
                  sizeSurcharges
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
