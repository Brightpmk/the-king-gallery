"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { Shirt } from "lucide-react";
import { useBagDrawer } from "@/components/BagDrawerProvider";
import { useCart } from "@/components/CartProvider";
import { StoreImage } from "@/components/StoreImage";
import { CampusSwitchNotice } from "@/components/storefront/CampusSwitchNotice";
import { ProductCard } from "@/components/storefront/ProductCard";
import { Reveal, RevealHeading } from "@/components/storefront/Reveal";
import { SizeChartModal } from "@/components/storefront/SizeChartModal";
import {
  EXIT_EASE,
  LUXURY_EASE
} from "@/components/storefront/StorefrontMotion";
import { getCssAspectRatio } from "@/lib/domain/catalog";
import { formatThb } from "@/lib/format";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";
import {
  countDistinctValidColorways,
  resolveFeaturedCollectionStats
} from "@/lib/storefront/featured-collection";
import type {
  StoreHomeCatalogView,
  StoreHomeCollectionGroup
} from "@/lib/storefront/types";

type HomeCatalogViewProps = {
  catalog: StoreHomeCatalogView;
  initialCampusSlug?: string;
};

function pickDefaultUniversitySlug(
  catalog: StoreHomeCatalogView,
  requestedSlug?: string
): string {
  if (
    requestedSlug &&
    catalog.universities.some((u) => u.university.slug === requestedSlug)
  ) {
    return requestedSlug;
  }

  const withPhotos = catalog.universities.find((entry) =>
    entry.collections.some(
      (col) =>
        col.purchasable && col.products.some((p) => Boolean(p.coverImageUrl))
    )
  );
  if (withPhotos) return withPhotos.university.slug;

  const withProducts = catalog.universities.find((entry) =>
    entry.collections.some((col) => col.products.length > 0)
  );
  if (withProducts) return withProducts.university.slug;

  return catalog.universities[0]?.university.slug ?? "";
}

function sortCollectionsForDisplay(
  collections: readonly StoreHomeCollectionGroup[]
): StoreHomeCollectionGroup[] {
  return [...collections].sort((a, b) => {
    const aScore = (a.purchasable ? 2 : 0) + (a.products.length > 0 ? 1 : 0);
    const bScore = (b.purchasable ? 2 : 0) + (b.products.length > 0 ? 1 : 0);
    return bScore - aScore;
  });
}

export function HomeCatalogView({
  catalog,
  initialCampusSlug
}: HomeCatalogViewProps) {
  const { hydrated, cart } = useCart();
  const { setRules } = useBagDrawer();

  const [userSelectedSlug, setUserSelectedSlug] = useState<string | null>(null);

  useEffect(() => {
    setRules(catalog.rules);
  }, [catalog.rules, setRules]);

  const selectedSlug = useMemo(() => {
    if (
      userSelectedSlug &&
      catalog.universities.some((u) => u.university.slug === userSelectedSlug)
    ) {
      return userSelectedSlug;
    }
    if (
      initialCampusSlug &&
      catalog.universities.some((u) => u.university.slug === initialCampusSlug)
    ) {
      return initialCampusSlug;
    }
    if (
      hydrated &&
      cart.university &&
      cart.lines.length > 0 &&
      catalog.universities.some(
        (u) => u.university.slug === cart.university?.slug
      )
    ) {
      return cart.university.slug;
    }
    return pickDefaultUniversitySlug(catalog);
  }, [
    userSelectedSlug,
    initialCampusSlug,
    hydrated,
    cart.university,
    cart.lines.length,
    catalog
  ]);

  const activeEntry = useMemo(() => {
    return (
      catalog.universities.find((u) => u.university.slug === selectedSlug) ??
      catalog.universities[0] ??
      null
    );
  }, [catalog.universities, selectedSlug]);

  const orderedCollections = useMemo(
    () =>
      activeEntry ? sortCollectionsForDisplay(activeEntry.collections) : [],
    [activeEntry]
  );

  function handleSelectCampus(slug: string) {
    if (slug === selectedSlug) return;
    setUserSelectedSlug(slug);
    if (typeof window !== "undefined") {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set("campus", slug);
      window.history.replaceState(null, "", nextUrl.pathname + nextUrl.search);
    }
  }

  if (catalog.universities.length === 0 || !activeEntry) {
    return (
      <div className="content-container">
        <section className="step-section">
          <div className="state">
            <span className="state-mark" aria-hidden="true">
              <Shirt size={20} strokeWidth={1.35} />
            </span>
            <h1>ยังไม่มีคอลเลกชันที่เปิดรับพรีออเดอร์</h1>
            <p>กรุณากลับมาตรวจสอบอีกครั้งเมื่อเปิดรอบพรีออเดอร์</p>
          </div>
        </section>
      </div>
    );
  }

  const { university, homepageCampaign } = activeEntry;
  const { featuredCollection, distinctColorwayCount, lowestPriceThb } =
    resolveFeaturedCollectionStats(
      orderedCollections,
      homepageCampaign.featuredCollectionId
    );

  const fallbackCollectionImage =
    featuredCollection?.coverImageUrl ??
    featuredCollection?.products.find((p) => p.coverImageUrl)?.coverImageUrl ??
    null;

  const desktopHeroImage =
    homepageCampaign.imageUrl ?? fallbackCollectionImage;
  const mobileHeroImage =
    homepageCampaign.mobileImageUrl ?? desktopHeroImage;
  const hasSeparateMobileHeroImage = Boolean(
    homepageCampaign.mobileImageUrl &&
      homepageCampaign.mobileImageUrl !== desktopHeroImage
  );

  const heroAspectRatio = homepageCampaign.imageAspectRatio;
  const heroFit = homepageCampaign.imageFit;
  const heroCssRatio = getCssAspectRatio(heroAspectRatio);
  const isHeroAutoRatio = heroAspectRatio === "auto";

  const heroHeadline =
    homepageCampaign.headline ||
    `${formatEditorialTitle(university.nameEn)} Edition`;
  const heroSubtitle =
    homepageCampaign.subtitle ||
    `${university.nameTh}${featuredCollection ? ` — ${featuredCollection.name}` : ""}`;
  const heroDescription =
    homepageCampaign.description ||
    "เสื้อเจอร์ซีย์พรีออเดอร์ประจำมหาวิทยาลัย สั่งทำพร้อมบริการสกรีนชื่อและหมายเลขรายตัว";
  const heroCtaLabel = homepageCampaign.ctaLabel || "เลือกชมคอลเลกชัน";

  const hasQuantityPromo =
    catalog.rules.quantityDiscount.enabled &&
    catalog.rules.quantityDiscount.fixedDiscountThb > 0;

  return (
    <div className="home-atelier">
      {/* Campus Edition Bar — Always immediately reachable */}
      {catalog.universities.length > 1 ? (
        <div className="campus-bar-wrap">
          <div className="campus-bar-inner">
            <span className="campus-bar-label" id="home-campus-label">
              Campus Edition
            </span>
            <div
              className="campus-bar-tabs"
              role="tablist"
              aria-labelledby="home-campus-label"
            >
              {catalog.universities.map(({ university: uni }) => {
                const isSelected = uni.slug === university.slug;
                return (
                  <button
                    key={uni.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`campus-bar-tab${isSelected ? " is-active" : ""}`}
                    onClick={() => handleSelectCampus(uni.slug)}
                  >
                    <span className="campus-bar-tab-en">
                      {formatEditorialTitle(uni.nameEn)}
                    </span>
                    <span className="campus-bar-tab-th">{uni.nameTh}</span>
                    {isSelected ? (
                      <m.span
                        layoutId="home-campus-underline"
                        className="campus-bar-indicator"
                        transition={{ duration: 0.32, ease: LUXURY_EASE }}
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Opening Architectural Showcase (First Viewport — Per-University Configurable) */}
      {homepageCampaign.enabled ? (
        <section className="home-hero" aria-labelledby="home-hero-title">
          <div className="home-hero-inner">
            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={`copy-${university.slug}`}
                className="home-hero-copy"
                initial={{ opacity: 0.25, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  y: -6,
                  transition: { duration: 0.16, ease: EXIT_EASE }
                }}
                transition={{ duration: 0.34, ease: LUXURY_EASE }}
              >
                <h1 id="home-hero-title" className="home-hero-title">
                  {heroHeadline}
                </h1>

                <p className="home-hero-edition">{heroSubtitle}</p>

                <p className="home-hero-lede">{heroDescription}</p>

                <dl className="home-hero-facts">
                  {lowestPriceThb !== null ? (
                    <div className="home-hero-fact">
                      <dt>Price</dt>
                      <dd>เริ่มต้น {formatThb(lowestPriceThb)}</dd>
                    </div>
                  ) : null}
                  <div className="home-hero-fact">
                    <dt>Personalization</dt>
                    <dd>รวมสกรีนชื่อ &amp; หมายเลข</dd>
                  </div>
                  {hasQuantityPromo ? (
                    <div className="home-hero-fact">
                      <dt>Group Order</dt>
                      <dd>
                        ครบ {catalog.rules.quantityDiscount.minQuantity} ตัว ลด{" "}
                        {formatThb(
                          catalog.rules.quantityDiscount.fixedDiscountThb
                        )}
                      </dd>
                    </div>
                  ) : featuredCollection ? (
                    <div className="home-hero-fact">
                      <dt>Collection</dt>
                      <dd>
                        {!featuredCollection.purchasable
                          ? "ปิดรับพรีออเดอร์"
                          : distinctColorwayCount > 0
                            ? `${distinctColorwayCount} สีพร้อมสั่งพรีออเดอร์`
                            : featuredCollection.name}
                      </dd>
                    </div>
                  ) : null}
                </dl>

                <div className="home-hero-actions">
                  <a href="#collections" className="btn btn-primary is-thai">
                    {heroCtaLabel}
                  </a>

                  {featuredCollection ? (
                    <Link
                      href={`/shop/${university.slug}/${featuredCollection.slug}`}
                      className="btn btn-secondary"
                    >
                      View {featuredCollection.name}
                    </Link>
                  ) : null}
                </div>
              </m.div>
            </AnimatePresence>

            <div className="home-hero-media">
              <AnimatePresence mode="wait" initial={false}>
                <m.div
                  key={`${university.slug}-${featuredCollection?.id ?? "empty"}-${desktopHeroImage ?? "none"}-${mobileHeroImage ?? "none"}`}
                  className="home-hero-frame is-curtain"
                  data-ratio={heroAspectRatio}
                  style={
                    heroCssRatio ? { aspectRatio: heroCssRatio } : undefined
                  }
                  initial={{ opacity: 0.35, scale: 1.02 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{
                    opacity: 0,
                    scale: 0.99,
                    transition: { duration: 0.16, ease: EXIT_EASE }
                  }}
                  transition={{ duration: 0.42, ease: LUXURY_EASE }}
                >
                  {desktopHeroImage || mobileHeroImage ? (
                    hasSeparateMobileHeroImage && mobileHeroImage ? (
                      <>
                        {desktopHeroImage ? (
                          <StoreImage
                            src={desktopHeroImage}
                            alt={
                              featuredCollection
                                ? `${featuredCollection.name} — ${university.nameEn}`
                                : university.nameEn
                            }
                            sizes="(min-width: 960px) 520px, 100vw"
                            priority
                            fit={heroFit}
                            autoAspect={isHeroAutoRatio}
                            className="home-hero-img-desktop"
                          />
                        ) : null}
                        <StoreImage
                          src={mobileHeroImage}
                          alt={
                            featuredCollection
                              ? `${featuredCollection.name} — ${university.nameEn}`
                              : university.nameEn
                          }
                          sizes="(max-width: 719px) 45vw, 520px"
                          priority
                          fit={heroFit}
                          autoAspect={isHeroAutoRatio}
                          className="home-hero-img-mobile"
                        />
                      </>
                    ) : (
                      <StoreImage
                        src={desktopHeroImage ?? mobileHeroImage}
                        alt={
                          featuredCollection
                            ? `${featuredCollection.name} — ${university.nameEn}`
                            : university.nameEn
                        }
                        sizes="(min-width: 960px) 520px, 100vw"
                        priority
                        fit={heroFit}
                        autoAspect={isHeroAutoRatio}
                      />
                    )
                  ) : (
                    <div className="home-hero-empty-frame">
                      <span className="home-hero-empty-mark">
                        {formatEditorialTitle(university.nameEn)}
                      </span>
                      <span className="home-hero-empty-sub">
                        {university.nameTh}
                      </span>
                    </div>
                  )}
                </m.div>
              </AnimatePresence>
            </div>
          </div>
        </section>
      ) : (
        <h1 className="sr-only">{heroHeadline}</h1>
      )}

      {/* Collection-Grouped Product Galleries */}
      <div className="content-container" id="collections">
        <div className="home-catalog-notice">
          <CampusSwitchNotice viewingUniversity={university} />
        </div>

        {orderedCollections.length === 0 ? (
          <div className="state">
            <span className="state-mark" aria-hidden="true">
              <Shirt size={20} strokeWidth={1.35} />
            </span>
            <h2>ยังไม่มีคอลเลกชันที่เปิดแสดง</h2>
            <p>
              ขณะนี้ยังไม่มีคอลเลกชันสำหรับ {university.nameTh}{" "}
              กรุณาเลือกชมมหาวิทยาลัยอื่นด้านบน
            </p>
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key={`cols-${university.slug}`}
              className="home-collections-stack"
              initial={{ opacity: 0.4, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{
                opacity: 0,
                transition: { duration: 0.14, ease: EXIT_EASE }
              }}
              transition={{ duration: 0.34, ease: LUXURY_EASE }}
            >
              {orderedCollections.map((collection, colIndex) => {
                const coverCssRatio = getCssAspectRatio(
                  collection.coverImageAspectRatio
                );
                const isAutoCover = collection.coverImageAspectRatio === "auto";

                return (
                  <section
                    key={collection.id}
                    className="home-collection-section"
                    aria-labelledby={`home-col-${collection.id}`}
                  >
                    <header className="home-collection-head">
                      <div className="home-collection-title-group">
                        <RevealHeading
                          id={`home-col-${collection.id}`}
                          className="sf-heading"
                        >
                          {collection.name}
                        </RevealHeading>
                        <Reveal
                          variant="fade"
                          delay={110}
                          className="home-collection-meta"
                        >
                          <span>{formatEditorialTitle(university.nameEn)}</span>
                          {!collection.purchasable ? (
                            <span className="home-collection-closed-badge">
                              ปิดรับพรีออเดอร์
                            </span>
                          ) : collection.products.length > 0 ? (
                            (() => {
                              const colColorwayCount =
                                countDistinctValidColorways(collection.products);
                              return colColorwayCount > 0 ? (
                                <span>
                                  {colColorwayCount}{" "}
                                  {colColorwayCount === 1
                                    ? "Colorway"
                                    : "Colorways"}
                                </span>
                              ) : null;
                            })()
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
                          View All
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
                            rules={catalog.rules}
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
                              "กำลังเตรียมรายการสินค้าสำหรับคอลเลกชันนี้ สามารถกดดูตารางไซส์หรือรายละเอียดคอลเลกชันได้"}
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
            </m.div>
          </AnimatePresence>
        )}

        {/* Quiet Factual Atelier Service Strip */}
        <section
          className="atelier-service-strip"
          aria-label="รายละเอียดการสั่งพรีออเดอร์และการจัดส่ง"
        >
          <Reveal className="atelier-service-col">
            <h2 className="atelier-service-title">Personalization Included</h2>
            <p className="atelier-service-body">
              เสื้อทุกตัวรวมบริการสกรีนชื่อภาษาอังกฤษ (สูงสุด 15 ตัวอักษร)
              และหมายเลขตามต้องการ ระบุแยกทีละตัวในขั้นตอนสั่งซื้อ
            </p>
          </Reveal>

          <Reveal className="atelier-service-col" delay={90}>
            <h2 className="atelier-service-title">
              Delivery &amp; Campus Pickup
            </h2>
            <p className="atelier-service-body">
              จัดส่งพัสดุตัวแรก{" "}
              {formatThb(catalog.rules.shippingRates.firstItemThb)} ตัวถัดไปตัวละ{" "}
              {formatThb(catalog.rules.shippingRates.additionalItemThb)}{" "}
              หรือรับสินค้าด้วยตนเองที่จุดนัดรับของมหาวิทยาลัย ฟรี
            </p>
          </Reveal>

          <Reveal className="atelier-service-col" delay={180}>
            <h2 className="atelier-service-title">
              Order Verification &amp; Tracking
            </h2>
            <p className="atelier-service-body">
              ชำระผ่าน QR พร้อมเพย์และแนบสลิป
              ทีมงานตรวจสอบทุกรายการพร้อมตรวจสอบสถานะได้ตลอดเวลาที่{" "}
              <Link href="/tracking" className="inline-editorial-link">
                Track Order
              </Link>
            </p>
          </Reveal>
        </section>
      </div>
    </div>
  );
}
