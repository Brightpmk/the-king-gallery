"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, Minus, Plus } from "lucide-react";
import { useBagDrawer } from "@/components/BagDrawerProvider";
import { useCart } from "@/components/CartProvider";
import { StoreImage } from "@/components/StoreImage";
import { ProductGallery } from "@/components/storefront/ProductGallery";
import { SizeChartModal } from "@/components/storefront/SizeChartModal";
import { UniversitySwitchModal } from "@/components/storefront/UniversitySwitchModal";
import { checkOrderQuantityBounds } from "@/lib/domain/cart";
import { calculateJerseyPrice } from "@/lib/domain/pricing";
import type { JerseySize } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";
import {
  formatEditorialTitle,
  resolveGarmentSwatch
} from "@/lib/storefront/color-swatch";
import type {
  StoreOrderRules,
  StoreProductColorway,
  StoreProductView
} from "@/lib/storefront/types";

type ProductDetailAtelierProps = {
  view: StoreProductView;
  rules: StoreOrderRules;
};

export function ProductDetailAtelier({
  view,
  rules
}: ProductDetailAtelierProps) {
  const {
    university,
    collection,
    colorways,
    universityEditions,
    otherCollections,
    pickupPoints,
    sizeSurcharges,
    purchasable
  } = view;
  const { hydrated, cart, totalQuantity, addItem } = useCart();
  const { openBag, setRules } = useBagDrawer();

  const initialColorway: StoreProductColorway = useMemo(() => {
    return (
      colorways.find((c) => c.productId === view.product.productId) ?? {
        ...view.product,
        coverImageUrl: view.product.images[0] ?? null
      }
    );
  }, [colorways, view.product]);

  const [activeColorwayId, setActiveColorwayId] = useState(
    initialColorway.productId
  );
  const [selectedSize, setSelectedSize] = useState<JerseySize | null>(
    initialColorway.availableSizes[0] ?? null
  );
  const [quantity, setQuantity] = useState(1);
  const [errorMessage, setErrorMessage] = useState("");
  const [pendingSwitchConfirm, setPendingSwitchConfirm] = useState(false);

  useEffect(() => {
    setRules(rules);
  }, [rules, setRules]);

  const activeProduct: StoreProductColorway = useMemo(() => {
    return (
      colorways.find((c) => c.productId === activeColorwayId) ?? initialColorway
    );
  }, [colorways, activeColorwayId, initialColorway]);

  const activePrice = selectedSize
    ? calculateJerseyPrice({
        basePriceThb: activeProduct.basePriceThb,
        size: selectedSize,
        collectionSizeSurcharges: sizeSurcharges
      })
    : {
        basePriceThb: activeProduct.basePriceThb,
        sizeSurchargeThb: 0,
        unitPriceThb: activeProduct.basePriceThb,
        lineTotalThb: activeProduct.basePriceThb
      };

  const lineTotalThb = activePrice.unitPriceThb * quantity;
  const isSameUniversityCart =
    !cart.university || cart.university.id === university.id;
  const existingQtyForCap = hydrated && isSameUniversityCart ? totalQuantity : 0;

  const maxAllowedQty =
    rules.maxOrderQuantity !== null
      ? Math.max(1, rules.maxOrderQuantity - existingQtyForCap)
      : rules.serverMaxJerseys;

  const hasColorwayThumbnails = colorways.some((c) => Boolean(c.coverImageUrl));
  const hasOtherUniversityInBag =
    hydrated &&
    cart.lines.length > 0 &&
    Boolean(cart.university) &&
    cart.university?.id !== university.id;

  function handleSelectColorway(next: StoreProductColorway) {
    if (next.productId === activeProduct.productId) return;
    setActiveColorwayId(next.productId);
    setSelectedSize((prev) =>
      prev && next.availableSizes.includes(prev)
        ? prev
        : (next.availableSizes[0] ?? null)
    );
    setErrorMessage("");

    if (typeof window !== "undefined") {
      window.history.replaceState(
        null,
        "",
        `/products/${encodeURIComponent(next.productId)}`
      );
    }
  }

  function commitAdd(replaceCrossUniversityCart: boolean) {
    if (!purchasable || !selectedSize) return;

    const baseCount = replaceCrossUniversityCart ? 0 : existingQtyForCap;
    const capCheck = checkOrderQuantityBounds({
      nextTotalQuantity: baseCount + quantity,
      maxOrderQuantity: rules.maxOrderQuantity,
      serverMaxJerseys: rules.serverMaxJerseys
    });

    if (!capCheck.ok) {
      setErrorMessage(capCheck.message);
      setPendingSwitchConfirm(false);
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
          productId: activeProduct.productId,
          name: activeProduct.name,
          color: activeProduct.color,
          basePriceThb: activeProduct.basePriceThb,
          availableSizes: activeProduct.availableSizes,
          coverImageUrl: activeProduct.coverImageUrl
        },
        sizeSurcharges,
        size: selectedSize,
        quantity
      },
      { replaceCrossUniversityCart }
    );

    if (result.status === "university_conflict") {
      setPendingSwitchConfirm(true);
      return;
    }

    setPendingSwitchConfirm(false);
    setErrorMessage("");
    openBag({
      addedLabel: `${formatEditorialTitle(activeProduct.name)} (${selectedSize})`,
      rules
    });
  }

  const displayTitle = formatEditorialTitle(activeProduct.name);

  return (
    <div className="content-container">
      <section className="pdp-section" aria-label="รายละเอียดสินค้า">
        <nav className="breadcrumb-trail" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href={`/shop/${university.slug}`}>
            {formatEditorialTitle(university.nameEn)}
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={`/shop/${university.slug}/${collection.slug}`}>
            {collection.name}
          </Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{displayTitle}</span>
        </nav>

        <div className="pdp-split">
          <ProductGallery
            key={activeProduct.productId}
            images={activeProduct.images}
            productName={activeProduct.name}
            color={activeProduct.color}
            transitionKey={activeProduct.productId}
          />

          <div className="pdp-atelier-rail">
            <div className="pdp-atelier-sticky">
              {/* Heading & live unit price */}
              <div className="pdp-head">
                <h1 className="pdp-title">{displayTitle}</h1>
                <p className="pdp-subtitle">
                  {collection.name} · {formatEditorialTitle(university.nameEn)}
                </p>

                <div className="pdp-price-row">
                  <p className="pdp-price" aria-live="polite">
                    {formatThb(activePrice.unitPriceThb)}
                  </p>
                  {activePrice.sizeSurchargeThb > 0 && selectedSize ? (
                    <span className="pdp-price-breakdown">
                      {`${formatThb(activePrice.basePriceThb)} + ${formatThb(activePrice.sizeSurchargeThb)} (${selectedSize})`}
                    </span>
                  ) : (
                    <span className="pdp-price-breakdown">
                      รวมสกรีนชื่อ &amp; หมายเลข
                    </span>
                  )}
                </div>
              </div>

              {!purchasable ? (
                <div className="form-notice is-warn" role="status">
                  <p className="flush-bottom" style={{ margin: 0 }}>
                    คอลเลกชันนี้ปิดรับพรีออเดอร์แล้ว ไม่สามารถเพิ่มลงตะกร้าได้
                  </p>
                </div>
              ) : null}

              {hasOtherUniversityInBag && cart.university ? (
                <div className="pdp-campus-alert" role="note">
                  ตะกร้าของคุณมีสินค้าของ{" "}
                  <strong>{formatEditorialTitle(cart.university.nameEn)}</strong>{" "}
                  อยู่ การเพิ่มสินค้าของ{" "}
                  <strong>{formatEditorialTitle(university.nameEn)}</strong>{" "}
                  จะขอให้ยืนยันการล้างตะกร้าเดิม
                </div>
              ) : null}

              {/* Colorway Selector (Consolidated Variants — 0ms instant switch) */}
              {colorways.length > 1 ? (
                <div className="pdp-option-block">
                  <div className="pdp-option-head">
                    <span className="pdp-option-label" id="pdp-color-label">
                      Colorway
                    </span>
                    <span className="pdp-option-value">{displayTitle}</span>
                  </div>

                  {hasColorwayThumbnails ? (
                    <div
                      className="pdp-swatch-thumbs"
                      role="group"
                      aria-labelledby="pdp-color-label"
                    >
                      {colorways.map((item) => {
                        const isSelected =
                          item.productId === activeProduct.productId;
                        const itemTitle = formatEditorialTitle(item.name);
                        const sw = resolveGarmentSwatch(item.color, item.name, {
                          preferName: true
                        });
                        return (
                          <button
                            key={item.productId}
                            type="button"
                            className={`pdp-swatch-thumb${
                              isSelected ? " is-selected" : ""
                            }`}
                            aria-pressed={isSelected}
                            aria-label={itemTitle}
                            title={itemTitle}
                            onClick={() => handleSelectColorway(item)}
                          >
                            {item.coverImageUrl ? (
                              <StoreImage
                                src={item.coverImageUrl}
                                alt=""
                                sizes="64px"
                                fit="cover"
                              />
                            ) : (
                              <span
                                className="swatch-disc is-md"
                                style={{ backgroundColor: sw.hex }}
                                data-light={sw.isLight ? "true" : "false"}
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      className="pdp-swatch-pills"
                      role="group"
                      aria-labelledby="pdp-color-label"
                    >
                      {colorways.map((item) => {
                        const isSelected =
                          item.productId === activeProduct.productId;
                        const itemTitle = formatEditorialTitle(item.name);
                        const sw = resolveGarmentSwatch(item.color, item.name, {
                          preferName: true
                        });
                        return (
                          <button
                            key={item.productId}
                            type="button"
                            className={`pdp-swatch-pill${
                              isSelected ? " is-selected" : ""
                            }`}
                            aria-pressed={isSelected}
                            onClick={() => handleSelectColorway(item)}
                          >
                            <span
                              className="swatch-disc"
                              style={{ backgroundColor: sw.hex }}
                              data-light={sw.isLight ? "true" : "false"}
                              aria-hidden="true"
                            />
                            <span>{itemTitle}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : null}

              {/* University Edition Selector (Right inside Product Detail!) */}
              {universityEditions.length > 1 ? (
                <div className="pdp-option-block">
                  <div className="pdp-option-head">
                    <span className="pdp-option-label" id="pdp-uni-label">
                      University Edition
                    </span>
                    <span className="pdp-option-value">
                      {university.nameTh}
                    </span>
                  </div>

                  <div
                    className="pdp-uni-grid"
                    role="navigation"
                    aria-labelledby="pdp-uni-label"
                  >
                    {universityEditions.map((edition) => (
                      <Link
                        key={edition.university.id}
                        href={`/products/${encodeURIComponent(edition.targetProductId)}`}
                        className={`pdp-uni-opt${edition.isCurrent ? " is-selected" : ""}`}
                        aria-current={edition.isCurrent ? "page" : undefined}
                        title={`${formatEditorialTitle(edition.university.nameEn)} — ${edition.university.nameTh}`}
                      >
                        <span className="pdp-uni-opt-en">
                          {formatEditorialTitle(edition.university.nameEn)}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="pdp-option-block">
                  <div className="pdp-option-head">
                    <span className="pdp-option-label">University Edition</span>
                    <span className="pdp-option-value">
                      {formatEditorialTitle(university.nameEn)} —{" "}
                      {university.nameTh}
                    </span>
                  </div>
                </div>
              )}

              {/* Size Selector + Size Guide */}
              <div className="pdp-option-block">
                <div className="pdp-option-head">
                  <span className="pdp-option-label" id="pdp-size-label">
                    Size{selectedSize ? ` — ${selectedSize}` : ""}
                  </span>
                  <SizeChartModal
                    collectionName={collection.name}
                    sizeChartImageUrl={collection.sizeChartImageUrl}
                    sizeSurcharges={sizeSurcharges}
                    className="is-inline"
                  />
                </div>

                <div
                  className="size-list"
                  role="group"
                  aria-labelledby="pdp-size-label"
                >
                  {activeProduct.availableSizes.map((option) => {
                    const isSelected = selectedSize === option;
                    const optionSurcharge = sizeSurcharges[option] ?? 0;

                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={!purchasable}
                        className={`size-opt${isSelected ? " is-selected" : ""}`}
                        aria-pressed={isSelected}
                        aria-label={
                          optionSurcharge > 0
                            ? `Size ${option}, plus ${optionSurcharge} THB`
                            : `Size ${option}`
                        }
                        onClick={() => {
                          setSelectedSize(option);
                          setErrorMessage("");
                        }}
                      >
                        <span aria-hidden="true">{option}</span>
                        {optionSurcharge > 0 ? (
                          <span className="size-opt-fee" aria-hidden="true">
                            +{optionSurcharge}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {errorMessage ? (
                <p className="form-alert" role="alert">
                  {errorMessage}
                </p>
              ) : null}

              {/* Quantity + Primary Add to Bag (Responsive across all viewports) */}
              <div className="pdp-purchase-cta">
                {purchasable ? (
                  <div className="pdp-cta-row">
                    <div
                      className="qty"
                      role="group"
                      aria-label={`Quantity for ${displayTitle}`}
                    >
                      <button
                        className="qty-btn"
                        type="button"
                        disabled={quantity <= 1}
                        aria-label="Decrease quantity"
                        onClick={() => {
                          setQuantity((v) => Math.max(1, v - 1));
                          setErrorMessage("");
                        }}
                      >
                        <Minus size={14} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      <input
                        className="qty-input"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={maxAllowedQty}
                        value={quantity}
                        aria-label={`Quantity for ${displayTitle}`}
                        onChange={(event) => {
                          if (event.target.value === "") return;
                          const next = Number(event.target.value);
                          if (Number.isFinite(next)) {
                            setQuantity(
                              Math.min(
                                maxAllowedQty,
                                Math.max(1, Math.floor(next))
                              )
                            );
                            setErrorMessage("");
                          }
                        }}
                      />
                      <button
                        className="qty-btn"
                        type="button"
                        disabled={
                          rules.maxOrderQuantity !== null &&
                          existingQtyForCap + quantity >= rules.maxOrderQuantity
                        }
                        aria-label="Increase quantity"
                        onClick={() => {
                          setQuantity((v) => v + 1);
                          setErrorMessage("");
                        }}
                      >
                        <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      className="btn btn-primary pdp-add-btn"
                      type="button"
                      disabled={!selectedSize}
                      onClick={() => commitAdd(false)}
                    >
                      Add to Bag — {formatThb(lineTotalThb)}
                    </button>
                  </div>
                ) : (
                  <Link
                    className="btn btn-secondary btn-block is-thai"
                    href={`/shop/${university.slug}`}
                  >
                    กลับไปดูคอลเลกชันอื่นของ{" "}
                    {formatEditorialTitle(university.nameEn)}
                  </Link>
                )}
              </div>

              {/* Quiet Factual Detail Accordions */}
              <div className="pdp-accordions">
                {activeProduct.description || collection.description ? (
                  <details className="pdp-accordion" open>
                    <summary className="pdp-accordion-summary">
                      <span>Description</span>
                      <ChevronDown
                        size={15}
                        strokeWidth={1.5}
                        className="pdp-accordion-icon"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="pdp-accordion-body">
                      <p>
                        {activeProduct.description ?? collection.description}
                      </p>
                    </div>
                  </details>
                ) : null}

                <details className="pdp-accordion" open>
                  <summary className="pdp-accordion-summary">
                    <span>Personalization Included</span>
                    <ChevronDown
                      size={15}
                      strokeWidth={1.5}
                      className="pdp-accordion-icon"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="pdp-accordion-body">
                    <p>
                      ราคานี้รวมบริการสกรีนชื่อภาษาอังกฤษ (A–Z / 0–9 สูงสุด 15
                      ตัวอักษร) และหมายเลขตามต้องการสำหรับเสื้อทุกตัว
                      โดยระบบจะให้ระบุรายละเอียดแยกทีละตัวในขั้นตอนสั่งซื้อ
                    </p>
                  </div>
                </details>

                <details className="pdp-accordion">
                  <summary className="pdp-accordion-summary">
                    <span>Shipping &amp; Campus Pickup</span>
                    <ChevronDown
                      size={15}
                      strokeWidth={1.5}
                      className="pdp-accordion-icon"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="pdp-accordion-body">
                    <p>
                      จัดส่งพัสดุตัวแรก{" "}
                      {formatThb(rules.shippingRates.firstItemThb)} ตัวถัดไปตัวละ{" "}
                      {formatThb(rules.shippingRates.additionalItemThb)}
                    </p>
                    {pickupPoints.length > 0 ? (
                      <p>
                        รับสินค้าด้วยตนเอง (ฟรี) ที่{" "}
                        {pickupPoints.map((p) => p.label).join(", ")}
                      </p>
                    ) : null}
                    {rules.maxOrderQuantity !== null ? (
                      <p>
                        จำกัดจำนวนสั่งซื้อสูงสุด {rules.maxOrderQuantity}{" "}
                        ตัวต่อคำสั่งซื้อ
                      </p>
                    ) : null}
                  </div>
                </details>

                {rules.quantityDiscount.enabled &&
                rules.quantityDiscount.fixedDiscountThb > 0 ? (
                  <details className="pdp-accordion">
                    <summary className="pdp-accordion-summary">
                      <span>Quantity Discount</span>
                      <ChevronDown
                        size={15}
                        strokeWidth={1.5}
                        className="pdp-accordion-icon"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="pdp-accordion-body">
                      <p>
                        สั่งซื้อรวมกันตั้งแต่ {rules.quantityDiscount.minQuantity}{" "}
                        ตัวขึ้นไปต่อคำสั่งซื้อ (คละคอลเลกชันในมหาวิทยาลัยเดียวกันได้)
                        รับส่วนลดทันที{" "}
                        {formatThb(rules.quantityDiscount.fixedDiscountThb)}
                      </p>
                    </div>
                  </details>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {/* Quiet Other Collections link row */}
        {otherCollections.length > 0 ? (
          <section
            className="pdp-more-collections"
            aria-label={`คอลเลกชันอื่นของ ${university.nameEn}`}
          >
            <h2 className="pdp-more-heading">
              More from {formatEditorialTitle(university.nameEn)}
            </h2>
            <div className="pdp-more-list">
              {otherCollections.map((col) => (
                <Link
                  key={col.slug}
                  href={`/shop/${university.slug}/${col.slug}`}
                  className="pdp-more-item"
                >
                  <div>
                    <span className="pdp-more-name">{col.name}</span>
                    <span className="pdp-more-status">
                      {col.purchasable ? "Pre-order Open" : "ปิดรับพรีออเดอร์"}
                    </span>
                  </div>
                  <ArrowUpRight
                    size={16}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </section>

      {pendingSwitchConfirm && cart.university ? (
        <UniversitySwitchModal
          currentUniversityName={`${formatEditorialTitle(cart.university.nameEn)} (${cart.university.nameTh})`}
          targetUniversityName={`${formatEditorialTitle(university.nameEn)} (${university.nameTh})`}
          confirmLabel="ล้างตะกร้าเดิมและเพิ่มสินค้านี้"
          onCancel={() => setPendingSwitchConfirm(false)}
          onConfirm={() => commitAdd(true)}
        />
      ) : null}
    </div>
  );
}
