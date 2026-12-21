"use client";

import Link from "next/link";
import { useEffect } from "react";
import { m } from "motion/react";
import { Shirt } from "lucide-react";
import { useBagDrawer } from "@/components/BagDrawerProvider";
import { CampusSwitchNotice } from "@/components/storefront/CampusSwitchNotice";
import { ProductCard } from "@/components/storefront/ProductCard";
import { SizeChartModal } from "@/components/storefront/SizeChartModal";
import { LUXURY_EASE } from "@/components/storefront/StorefrontMotion";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";
import type {
  StoreCollectionView,
  StoreOrderRules
} from "@/lib/storefront/types";

type CollectionShopViewProps = {
  view: StoreCollectionView;
  rules: StoreOrderRules;
};

export function CollectionShopView({ view, rules }: CollectionShopViewProps) {
  const { university, collection, siblings, sizeSurcharges, products } = view;
  const { setRules } = useBagDrawer();

  useEffect(() => {
    setRules(rules);
  }, [rules, setRules]);

  return (
    <section
      className="catalog-page-section"
      id="shop"
      aria-labelledby="collection-heading"
    >
      <nav className="breadcrumb-trail" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/shop/${university.slug}`}>
          {formatEditorialTitle(university.nameEn)}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{collection.name}</span>
      </nav>

      {siblings.length > 1 ? (
        <nav className="collection-tabs" aria-label="Switch collection">
          {siblings.map((sib) => {
            const isCurrent = sib.slug === collection.slug;
            return (
              <Link
                key={sib.slug}
                href={`/shop/${university.slug}/${sib.slug}`}
                className="collection-tab-chip"
                aria-current={isCurrent ? "page" : undefined}
              >
                <span>{sib.name}</span>
                {!sib.purchasable ? (
                  <span className="collection-tab-closed">Closed</span>
                ) : null}
                {isCurrent ? (
                  <m.span
                    layoutId="collection-tab-indicator"
                    className="collection-tab-indicator"
                    transition={{ duration: 0.3, ease: LUXURY_EASE }}
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>
      ) : null}

      <CampusSwitchNotice viewingUniversity={university} />

      <header className="catalog-page-head">
        <div className="catalog-page-head-copy">
          <h1 id="collection-heading" className="sf-display">
            {collection.name}
          </h1>
          <p className="sf-lede">
            {collection.description ??
              `${formatEditorialTitle(university.nameEn)} — ${university.nameTh}`}
          </p>
        </div>

        <div className="catalog-page-head-tools">
          <span className="sf-count">
            {products.length} {products.length === 1 ? "Piece" : "Pieces"}
          </span>
          <SizeChartModal
            collectionName={collection.name}
            sizeChartImageUrl={collection.sizeChartImageUrl}
            sizeGuide={collection.sizeGuide}
            sizeSurcharges={sizeSurcharges}
          />
        </div>
      </header>

      {!collection.purchasable ? (
        <div
          className="form-notice is-warn"
          role="status"
          style={{ marginBottom: "28px" }}
        >
          <p className="flush-bottom" style={{ margin: 0 }}>
            คอลเลกชันนี้ปิดรับพรีออเดอร์แล้ว แสดงสินค้าเพื่อการอ้างอิงเท่านั้น
            ไม่สามารถเพิ่มลงตะกร้าได้
          </p>
        </div>
      ) : null}

      {products.length === 0 ? (
        <div className="state">
          <span className="state-mark" aria-hidden="true">
            <Shirt size={20} strokeWidth={1.35} />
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
        <div className="atelier-grid">
          {products.map((product, index) => (
            <ProductCard
              key={product.productId}
              university={university}
              collection={collection}
              product={product}
              colorways={products}
              sizeSurcharges={sizeSurcharges}
              rules={rules}
              priority={index < 3}
              headingLevel="h2"
              revealIndex={index}
            />
          ))}
        </div>
      )}
    </section>
  );
}
