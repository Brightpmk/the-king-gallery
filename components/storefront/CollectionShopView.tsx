"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  Check,
  Maximize2,
  Minus,
  Plus,
  Shirt
} from "lucide-react";
import { useCart } from "@/components/CartProvider";
import { StoreImage } from "@/components/StoreImage";
import { CampusSwitchNotice } from "@/components/storefront/CampusSwitchNotice";
import { SizeChartModal } from "@/components/storefront/SizeChartModal";
import { StoreStepProgress } from "@/components/storefront/StoreStepProgress";
import { UniversitySwitchModal } from "@/components/storefront/UniversitySwitchModal";
import { LUXURY_EASE } from "@/components/storefront/StorefrontMotion";
import { checkOrderQuantityBounds } from "@/lib/domain/cart";
import { getCssAspectRatio } from "@/lib/domain/catalog";
import { calculateJerseyPrice } from "@/lib/domain/pricing";
import type { JerseySize } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";
import type {
  StoreCollectionView,
  StoreOrderRules,
  StoreProductSummary
} from "@/lib/storefront/types";

type CollectionShopViewProps = {
  view: StoreCollectionView;
  rules: StoreOrderRules;
};

type ProductCardChoice = {
  size: JerseySize;
  quantity: number;
};

export function CollectionShopView({ view, rules }: CollectionShopViewProps) {
  const { university, collection, siblings, sizeSurcharges, products } = view;
  const { hydrated, cart, totalQuantity, merchandiseSubtotalThb, addItem } =
    useCart();

  const [choices, setChoices] = useState<Record<string, ProductCardChoice>>({});
  const [addedProductId, setAddedProductId] = useState<string | null>(null);
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});
  const [pendingSwitchAdd, setPendingSwitchAdd] = useState<{
    product: StoreProductSummary;
    size: JerseySize;
    quantity: number;
  } | null>(null);

  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) {
        clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const isSameUniversityCart =
    !cart.university || cart.university.id === university.id;
  const existingQtyForCap = hydrated && isSameUniversityCart ? totalQuantity : 0;

  function getChoice(product: StoreProductSummary): ProductCardChoice {
    const stored = choices[product.productId];
    const defaultSize = product.availableSizes[0] ?? "M";
    const size =
      stored && product.availableSizes.includes(stored.size)
        ? stored.size
        : defaultSize;
    const quantity = stored ? Math.max(1, stored.quantity) : 1;
    return { size, quantity };
  }

  function updateChoice(
    product: StoreProductSummary,
    patch: Partial<ProductCardChoice>
  ) {
    const current = getChoice(product);
    setChoices((prev) => ({
      ...prev,
      [product.productId]: {
        size: patch.size ?? current.size,
        quantity:
          patch.quantity !== undefined
            ? Math.max(1, Math.floor(patch.quantity))
            : current.quantity
      }
    }));
    setCardErrors((prev) => {
      if (!prev[product.productId]) return prev;
      const next = { ...prev };
      delete next[product.productId];
      return next;
    });
  }

  function commitAdd(
    product: StoreProductSummary,
    size: JerseySize,
    quantity: number,
    replaceCrossUniversityCart: boolean
  ) {
    if (!collection.purchasable) {
      return;
    }

    const baseCount = replaceCrossUniversityCart ? 0 : existingQtyForCap;
    const capCheck = checkOrderQuantityBounds({
      nextTotalQuantity: baseCount + quantity,
      maxOrderQuantity: rules.maxOrderQuantity,
      serverMaxJerseys: rules.serverMaxJerseys
    });

    if (!capCheck.ok) {
      setCardErrors((prev) => ({
        ...prev,
        [product.productId]: capCheck.message
      }));
      setPendingSwitchAdd(null);
      return;
    }

    const result = addItem(
      {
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
        sizeSurcharges,
        size,
        quantity
      },
      { replaceCrossUniversityCart }
    );

    if (result.status === "university_conflict") {
      setPendingSwitchAdd({ product, size, quantity });
      return;
    }

    setPendingSwitchAdd(null);
    setCardErrors((prev) => {
      if (!prev[product.productId]) return prev;
      const next = { ...prev };
      delete next[product.productId];
      return next;
    });

    setAddedProductId(product.productId);
    if (addedTimerRef.current) {
      clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = setTimeout(() => {
      setAddedProductId((curr) => (curr === product.productId ? null : curr));
    }, 1400);
  }

  const showShopActionBar =
    hydrated && isSameUniversityCart && totalQuantity > 0;
  const isAutoProductImage = collection.productImageAspectRatio === "auto";
  const productImageCssRatio = getCssAspectRatio(
    collection.productImageAspectRatio
  );

  return (
    <section
      className="step-section"
      id="shop"
      aria-labelledby="collection-heading"
    >
      <StoreStepProgress
        current="shop"
        universitySlug={university.slug}
        collectionSlug={collection.slug}
      />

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
                  <motion.span
                    layoutId="collection-tab-indicator"
                    className="collection-tab-indicator"
                    transition={{ duration: 0.28, ease: LUXURY_EASE }}
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>
      ) : null}

      <CampusSwitchNotice viewingUniversity={university} />

      <div className="section-head">
        <div className="section-head-text">
          <h1 id="collection-heading" className="sf-heading">
            {collection.name}
          </h1>
          {collection.description ? (
            <p className="sf-lede">{collection.description}</p>
          ) : (
            <p className="sf-lede">{university.nameTh}</p>
          )}
        </div>

        <div className="section-head-actions">
          <SizeChartModal
            collectionName={collection.name}
            sizeChartImageUrl={collection.sizeChartImageUrl}
            sizeSurcharges={sizeSurcharges}
          />
        </div>
      </div>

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
            <Shirt size={20} strokeWidth={1.5} />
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
        <div className="product-grid">
          {products.map((product, index) => {
            const choice = getChoice(product);
            const priced = calculateJerseyPrice({
              basePriceThb: product.basePriceThb,
              size: choice.size,
              collectionSizeSurcharges: sizeSurcharges
            });
            const cardError = cardErrors[product.productId];
            const isAdded = addedProductId === product.productId;
            const maxAllowedForCard =
              rules.maxOrderQuantity !== null
                ? Math.max(1, rules.maxOrderQuantity - existingQtyForCap)
                : rules.serverMaxJerseys;

            return (
              <article className="product-card" key={product.productId}>
                <Link
                  className="product-card-media"
                  data-ratio={collection.productImageAspectRatio}
                  data-has-image={product.coverImageUrl ? "true" : "false"}
                  style={
                    productImageCssRatio
                      ? { aspectRatio: productImageCssRatio }
                      : undefined
                  }
                  href={`/products/${encodeURIComponent(product.productId)}`}
                  aria-label={`View ${product.name} (${product.color}) gallery`}
                >
                  <StoreImage
                    src={product.coverImageUrl}
                    alt={`${product.name} — ${product.color}`}
                    sizes="(min-width: 1024px) 410px, (min-width: 640px) 48vw, 100vw"
                    priority={index < 2}
                    fit={collection.productImageFit}
                    autoAspect={isAutoProductImage}
                    placeholderLabel={product.name}
                  />
                  {!collection.purchasable ? (
                    <span className="product-tag" data-status="closed">
                      ปิดรับพรีออเดอร์
                    </span>
                  ) : null}
                  {product.coverImageUrl ? (
                    <span
                      className="product-card-media-hint"
                      aria-hidden="true"
                    >
                      <Maximize2 size={14} strokeWidth={1.5} />
                    </span>
                  ) : null}
                </Link>

                <div className="product-card-info">
                  <div className="product-card-headline">
                    <h2 className="product-card-name">
                      <Link
                        className="product-card-link"
                        href={`/products/${encodeURIComponent(product.productId)}`}
                      >
                        {product.name}
                      </Link>
                    </h2>
                    <p className="product-card-price" aria-live="polite">
                      {formatThb(priced.unitPriceThb)}
                    </p>
                  </div>
                  <div className="product-card-sub">
                    <p className="product-card-color">{product.color}</p>
                    {priced.sizeSurchargeThb > 0 ? (
                      <p className="price-note">
                        {`${formatThb(product.basePriceThb)} + ${formatThb(priced.sizeSurchargeThb)} (${choice.size})`}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="product-card-sizes">
                  <div className="size-field">
                    <div className="size-field-head">
                      <span
                        className="size-field-label"
                        id={`size-label-${product.productId}`}
                      >
                        Size
                      </span>
                      <span className="size-field-value">{choice.size}</span>
                    </div>

                    <div
                      className="size-list"
                      role="group"
                      aria-labelledby={`size-label-${product.productId}`}
                    >
                      {product.availableSizes.map((size) => {
                        const surcharge = sizeSurcharges[size] ?? 0;
                        const isSelected = choice.size === size;

                        return (
                          <button
                            key={size}
                            type="button"
                            disabled={!collection.purchasable}
                            className={`size-opt${isSelected ? " is-selected" : ""}`}
                            aria-pressed={isSelected}
                            aria-label={
                              surcharge > 0
                                ? `Size ${size}, plus ${surcharge} THB`
                                : `Size ${size}`
                            }
                            onClick={() => updateChoice(product, { size })}
                          >
                            <span aria-hidden="true">{size}</span>
                            {surcharge > 0 ? (
                              <span
                                className="size-opt-fee"
                                aria-hidden="true"
                              >
                                {`+${surcharge}`}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>

                    {cardError ? (
                      <p className="field-error" role="alert">
                        {cardError}
                      </p>
                    ) : null}
                  </div>
                </div>

                {collection.purchasable ? (
                  <div className="product-card-action">
                    <div
                      className="qty"
                      role="group"
                      aria-label={`Quantity for ${product.name}`}
                    >
                      <button
                        className="qty-btn"
                        type="button"
                        disabled={choice.quantity <= 1}
                        aria-label={`Decrease quantity for ${product.name}`}
                        onClick={() =>
                          updateChoice(product, {
                            quantity: Math.max(1, choice.quantity - 1)
                          })
                        }
                      >
                        <Minus size={14} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      <input
                        className="qty-input"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={maxAllowedForCard}
                        value={choice.quantity}
                        aria-label={`Quantity for ${product.name}`}
                        onChange={(event) => {
                          if (event.target.value === "") return;
                          const next = Number(event.target.value);
                          if (Number.isFinite(next)) {
                            updateChoice(product, {
                              quantity: Math.min(
                                maxAllowedForCard,
                                Math.max(1, Math.floor(next))
                              )
                            });
                          }
                        }}
                      />
                      <button
                        className="qty-btn"
                        type="button"
                        disabled={
                          rules.maxOrderQuantity !== null &&
                          existingQtyForCap + choice.quantity >=
                            rules.maxOrderQuantity
                        }
                        aria-label={`Increase quantity for ${product.name}`}
                        onClick={() =>
                          updateChoice(product, {
                            quantity: choice.quantity + 1
                          })
                        }
                      >
                        <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      className={`btn ${isAdded ? "btn-secondary" : "btn-primary"}`}
                      type="button"
                      onClick={() =>
                        commitAdd(product, choice.size, choice.quantity, false)
                      }
                    >
                      {isAdded ? (
                        <>
                          <Check size={15} strokeWidth={1.75} aria-hidden="true" />
                          <span>Added</span>
                        </>
                      ) : (
                        <span>Add to Bag</span>
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="product-card-action-closed">
                    <Link
                      className="btn btn-secondary btn-sm btn-block"
                      href={`/products/${encodeURIComponent(product.productId)}`}
                    >
                      View Gallery
                    </Link>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {showShopActionBar ? (
        <div className="action-bar">
          <div className="action-bar-inner">
            <dl className="action-bar-total">
              <dt>
                {totalQuantity === 1 ? "1 Item in Bag" : `${totalQuantity} Items in Bag`}
              </dt>
              <dd>{formatThb(merchandiseSubtotalThb)}</dd>
            </dl>

            <div className="action-bar-row">
              <Link className="btn btn-primary" href="/cart">
                <span>View Bag</span>
                <ArrowRight size={15} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      {pendingSwitchAdd && cart.university ? (
        <UniversitySwitchModal
          currentUniversityName={`${cart.university.nameEn} (${cart.university.nameTh})`}
          targetUniversityName={`${university.nameEn} (${university.nameTh})`}
          confirmLabel="ล้างตะกร้าเดิมและเพิ่มสินค้านี้"
          onCancel={() => setPendingSwitchAdd(null)}
          onConfirm={() =>
            commitAdd(
              pendingSwitchAdd.product,
              pendingSwitchAdd.size,
              pendingSwitchAdd.quantity,
              true
            )
          }
        />
      ) : null}
    </section>
  );
}
