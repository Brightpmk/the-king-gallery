import Link from "next/link";
import { KgCampusNotice } from "@/components/flagship/KgCampusNotice";
import { KgProductCard } from "@/components/flagship/KgProductCard";
import { KgSizeGuide } from "@/components/flagship/KgSizeGuide";
import { formatThb } from "@/lib/format";
import { displayTitle, pieceCountLabel } from "@/lib/storefront/display";
import type {
  StoreCollectionView,
  StoreOrderRules,
  StoreUniversity
} from "@/lib/storefront/types";

/**
 * Orders collections for campus browsing so purchasable collections with
 * products lead above the fold, followed by upcoming empty collections and
 * visible closed collections, preserving admin order within each tier.
 */
export function orderCollectionsForShop(
  collections: StoreCollectionView[]
): StoreCollectionView[] {
  const rank = (view: StoreCollectionView): number => {
    if (view.collection.purchasable && view.products.length > 0) {
      return 0;
    }
    if (view.collection.purchasable) {
      return 1;
    }
    return 2;
  };
  return [...collections].sort((a, b) => rank(a) - rank(b));
}

function collectionState(view: StoreCollectionView): string {
  if (!view.collection.purchasable) {
    return "Pre-order closed";
  }
  return view.products.length > 0 ? pieceCountLabel(view.products.length) : "Soon";
}

type CampusIntroProps = {
  university: StoreUniversity;
  collections: StoreCollectionView[];
  rules: StoreOrderRules;
  /** When set, the page is a single collection and the intro links siblings. */
  current?: StoreCollectionView;
};

export function CampusIntro({
  university,
  collections,
  rules,
  current
}: CampusIntroProps) {
  const campusName = displayTitle(university.nameEn);
  const title = current ? current.collection.name : campusName;
  const showIndex = collections.length > 1;
  const { shippingRates, quantityDiscount } = rules;

  return (
    <>
      <KgCampusNotice viewing={{ id: university.id, nameEn: campusName }} />
      <header className="kg-campus-head" data-has-index={showIndex}>
        <div className="kg-campus-titles">
          {current ? (
            <p className="kg-crumb">
              <Link href={`/shop/${university.slug}`}>{campusName}</Link>
              <span className="kg-crumb-sep" aria-hidden="true" />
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

        {showIndex ? (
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
                      scroll={current ? true : undefined}
                    >
                      <span>{view.collection.name}</span>
                      <span className="kg-index-state">{collectionState(view)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : (
          <p className="kg-campus-note kg-th">
            รวมสกรีนชื่อและหมายเลขทุกตัว
            <br />
            จัดส่งตัวแรก {formatThb(shippingRates.firstItemThb)} ตัวถัดไป{" "}
            {formatThb(shippingRates.additionalItemThb)}
            {quantityDiscount.enabled && quantityDiscount.fixedDiscountThb > 0
              ? ` · สั่งครบ ${quantityDiscount.minQuantity} ตัว ลด ${formatThb(quantityDiscount.fixedDiscountThb)}`
              : ""}
          </p>
        )}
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
  const state = collectionState(view);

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
              <Link
                href={`/shop/${university.slug}/${collection.slug}`}
                className="kg-collection-title-link"
              >
                {collection.name}
              </Link>
            </h2>
            {collection.description ? (
              <p className="kg-collection-desc kg-th">{collection.description}</p>
            ) : null}
          </div>
        ) : (
          <p className="kg-collection-state">{state}</p>
        )}
        <div className="kg-collection-tools">
          {showTitle ? <span className="kg-collection-state">{state}</span> : null}
          <KgSizeGuide
            collectionName={collection.name}
            sizeChartImageUrl={collection.sizeChartImageUrl}
            sizeSurcharges={sizeSurcharges}
          />
        </div>
      </header>

      {!collection.purchasable ? (
        <p className="kg-collection-closed-note kg-th" role="status">
          คอลเลกชันนี้ปิดรับพรีออเดอร์แล้ว สามารถชมรายละเอียดสินค้าได้แต่ไม่สามารถเพิ่มลงตะกร้าได้
        </p>
      ) : null}

      {products.length === 0 ? (
        <div className="kg-collection-empty">
          <p className="kg-th">
            ยังไม่มีสินค้าในคอลเลกชันนี้ กรุณากลับมาตรวจสอบอีกครั้ง
          </p>
          {!showTitle ? (
            <Link href={`/shop/${university.slug}`} className="kg-link">
              Back to {displayTitle(university.nameEn)}
            </Link>
          ) : null}
        </div>
      ) : (
        <ul className="kg-grid">
          {products.map((product, index) => (
            <li key={product.productId}>
              <KgProductCard
                fromPriceThb={product.fromPriceThb}
                headingLevel={showTitle ? "h3" : "h2"}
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
