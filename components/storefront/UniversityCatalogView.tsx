"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Shirt } from "lucide-react";
import { useBagDrawer } from "@/components/BagDrawerProvider";
import { StoreImage } from "@/components/StoreImage";
import { CampusSwitchNotice } from "@/components/storefront/CampusSwitchNotice";
import { ProductCard } from "@/components/storefront/ProductCard";
import { Reveal, RevealHeading } from "@/components/storefront/Reveal";
import { SizeChartModal } from "@/components/storefront/SizeChartModal";
import { getCssAspectRatio } from "@/lib/domain/catalog";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";
import type { StoreUniversityView } from "@/lib/storefront/types";

type UniversityCatalogViewProps = {
  view: StoreUniversityView;
};

export function UniversityCatalogView({ view }: UniversityCatalogViewProps) {
  const { university, allUniversities, collections, rules } = view;
  const { setRules } = useBagDrawer();

  useEffect(() => {
    setRules(rules);
  }, [rules, setRules]);

  const orderedCollections = [...collections].sort((a, b) => {
    const aScore = (a.purchasable ? 2 : 0) + (a.products.length > 0 ? 1 : 0);
    const bScore = (b.purchasable ? 2 : 0) + (b.products.length > 0 ? 1 : 0);
    return bScore - aScore;
  });

  return (
    <div className="content-container">
      <section className="catalog-page-section" aria-labelledby="uni-heading">
        <nav className="breadcrumb-trail" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">
            {formatEditorialTitle(university.nameEn)}
          </span>
        </nav>

        <header className="catalog-page-head">
          <div className="catalog-page-head-copy">
            <h1 id="uni-heading" className="sf-display">
              {formatEditorialTitle(university.nameEn)}
            </h1>
            <p className="sf-lede">{university.nameTh}</p>
          </div>

          {allUniversities.length > 1 ? (
            <nav
              className="campus-switch-pills"
              aria-label="Switch university"
            >
              {allUniversities.map((uni) => {
                const isCurrent = uni.id === university.id;
                return (
                  <Link
                    key={uni.id}
                    href={`/shop/${uni.slug}`}
                    className={`campus-switch-pill${isCurrent ? " is-active" : ""}`}
                    aria-current={isCurrent ? "page" : undefined}
                  >
                    {formatEditorialTitle(uni.nameEn)}
                  </Link>
                );
              })}
            </nav>
          ) : null}
        </header>

        <CampusSwitchNotice viewingUniversity={university} />

        {orderedCollections.length === 0 ? (
          <div className="state">
            <span className="state-mark" aria-hidden="true">
              <Shirt size={20} strokeWidth={1.35} />
            </span>
            <h2>ยังไม่มีคอลเลกชันที่เปิดแสดง</h2>
            <p>
              ขณะนี้ยังไม่มีคอลเลกชันสำหรับ {university.nameTh}{" "}
              กรุณากลับมาตรวจสอบอีกครั้ง
            </p>
            <Link href="/" className="btn btn-secondary btn-sm is-thai">
              กลับหน้าหลัก
            </Link>
          </div>
        ) : (
          <div className="home-collections-stack">
            {orderedCollections.map((collection, colIndex) => {
              const coverCssRatio = getCssAspectRatio(
                collection.coverImageAspectRatio
              );
              const isAutoCover = collection.coverImageAspectRatio === "auto";

              return (
                <section
                  key={collection.id}
                  className="home-collection-section"
                  aria-labelledby={`uni-col-${collection.id}`}
                >
                  <header className="home-collection-head">
                    <div className="home-collection-title-group">
                      <RevealHeading
                        id={`uni-col-${collection.id}`}
                        className="sf-heading"
                      >
                        {collection.name}
                      </RevealHeading>
                      <Reveal
                        variant="fade"
                        delay={110}
                        className="home-collection-meta"
                      >
                        <span>
                          {collection.purchasable
                            ? "Pre-order Open"
                            : "ปิดรับพรีออเดอร์"}
                        </span>
                        {collection.products.length > 0 ? (
                          <span>
                            {collection.products.length}{" "}
                            {collection.products.length === 1
                              ? "Colorway"
                              : "Colorways"}
                          </span>
                        ) : null}
                      </Reveal>
                      {collection.description ? (
                        <p className="sf-lede">{collection.description}</p>
                      ) : null}
                    </div>

                    <div className="home-collection-actions">
                      <SizeChartModal
                        collectionName={collection.name}
                        sizeChartImageUrl={collection.sizeChartImageUrl}
                        sizeGuide={collection.sizeGuide}
                        sizeSurcharges={collection.sizeSurcharges}
                      />
                      <Link
                        href={`/shop/${university.slug}/${collection.slug}`}
                        className="text-action-link"
                      >
                        View Collection
                      </Link>
                    </div>
                  </header>

                  {collection.products.length > 0 ? (
                    <div className="atelier-grid">
                      {collection.products.map((product, prodIndex) => (
                        <ProductCard
                          key={product.productId}
                          university={university}
                          collection={collection}
                          product={product}
                          colorways={collection.products}
                          sizeSurcharges={collection.sizeSurcharges}
                          rules={rules}
                          priority={colIndex === 0 && prodIndex < 3}
                          revealIndex={prodIndex}
                        />
                      ))}
                    </div>
                  ) : (
                    <Link
                      href={`/shop/${university.slug}/${collection.slug}`}
                      className="collection-feature-banner"
                    >
                      <div
                        className="collection-feature-media"
                        data-ratio={collection.coverImageAspectRatio}
                        style={
                          coverCssRatio
                            ? { aspectRatio: coverCssRatio }
                            : undefined
                        }
                      >
                        <StoreImage
                          src={collection.coverImageUrl}
                          alt={collection.name}
                          sizes="(min-width: 960px) 520px, 100vw"
                          priority={colIndex === 0}
                          fit={collection.coverImageFit}
                          autoAspect={isAutoCover}
                          placeholderLabel={collection.name}
                        />
                      </div>
                      <div className="collection-feature-copy">
                        <h3 className="collection-feature-title">
                          {collection.name}
                        </h3>
                        <p className="collection-feature-desc">
                          {collection.description ||
                            "กำลังเตรียมรายการสินค้าสำหรับคอลเลกชันนี้ สามารถตรวจสอบตารางขนาดล่วงหน้าได้"}
                        </p>
                        <span className="text-action-link">
                          Open Collection
                        </span>
                      </div>
                    </Link>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
