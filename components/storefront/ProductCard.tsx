"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { Check, Plus, X } from "lucide-react";
import { useBagDrawer } from "@/components/BagDrawerProvider";
import { useCart } from "@/components/CartProvider";
import { StoreImage } from "@/components/StoreImage";
import { QuickAddModal } from "@/components/storefront/QuickAddModal";
import {
  EXIT_EASE,
  LUXURY_EASE
} from "@/components/storefront/StorefrontMotion";
import { UniversitySwitchModal } from "@/components/storefront/UniversitySwitchModal";
import { checkOrderQuantityBounds } from "@/lib/domain/cart";
import {
  getCssAspectRatio,
  type ImageAspectRatio,
  type ImageFitMode,
  type SizeSurchargeMap
} from "@/lib/domain/catalog";
import type { JerseySize } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";
import {
  formatEditorialTitle,
  resolveGarmentSwatch
} from "@/lib/storefront/color-swatch";
import type {
  StoreOrderRules,
  StoreProductSummary,
  StoreUniversity
} from "@/lib/storefront/types";

type ProductCardProps = {
  university: StoreUniversity;
  collection: {
    id: string;
    slug: string;
    name: string;
    purchasable: boolean;
    productImageAspectRatio: ImageAspectRatio;
    productImageFit: ImageFitMode;
  };
  product: StoreProductSummary;
  sizeSurcharges: SizeSurchargeMap;
  rules: StoreOrderRules;
  priority?: boolean;
  headingLevel?: "h2" | "h3";
};

type InlineTrayState = "closed" | "open" | "added";

export function ProductCard({
  university,
  collection,
  product,
  sizeSurcharges,
  rules,
  priority = false,
  headingLevel = "h3"
}: ProductCardProps) {
  const { cart, totalQuantity, addItem } = useCart();
  const { openBag } = useBagDrawer();

  const [mobileModalOpen, setMobileModalOpen] = useState(false);
  const [trayState, setTrayState] = useState<InlineTrayState>("closed");
  const [addedSize, setAddedSize] = useState<JerseySize | null>(null);
  const [trayError, setTrayError] = useState("");
  const [pendingSwitchSize, setPendingSwitchSize] = useState<JerseySize | null>(
    null
  );

  const trayId = useId();
  const trayRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);

  const isAutoRatio = collection.productImageAspectRatio === "auto";
  const cssRatio = getCssAspectRatio(collection.productImageAspectRatio);
  const displayName = formatEditorialTitle(product.name);
  const swatch = resolveGarmentSwatch(product.color, product.name, {
    preferName: true
  });
  const productHref = `/products/${encodeURIComponent(product.productId)}`;

  const isSameUniversityCart =
    !cart.university || cart.university.id === university.id;
  const existingQtyForCap = isSameUniversityCart ? totalQuantity : 0;

  useEffect(() => {
    if (trayState === "closed") return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setTrayState("closed");
        setTrayError("");
        window.setTimeout(() => toggleRef.current?.focus(), 0);
      }
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      const within =
        trayRef.current?.contains(target) ||
        toggleRef.current?.contains(target);
      if (!within) {
        setTrayState("closed");
        setTrayError("");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [trayState]);

  function commitInlineSize(size: JerseySize, replaceCrossUniversity: boolean) {
    if (!collection.purchasable) return;

    const baseCount = replaceCrossUniversity ? 0 : existingQtyForCap;
    const capCheck = checkOrderQuantityBounds({
      nextTotalQuantity: baseCount + 1,
      maxOrderQuantity: rules.maxOrderQuantity,
      serverMaxJerseys: rules.serverMaxJerseys
    });

    if (!capCheck.ok) {
      setTrayError(capCheck.message);
      setPendingSwitchSize(null);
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
        quantity: 1
      },
      { replaceCrossUniversityCart: replaceCrossUniversity }
    );

    if (result.status === "university_conflict") {
      setPendingSwitchSize(size);
      return;
    }

    setPendingSwitchSize(null);
    setTrayError("");
    setAddedSize(size);
    setTrayState("added");
  }

  return (
    <>
      <article
        className="atelier-card"
        data-tray-open={trayState !== "closed" ? "true" : "false"}
      >
        <div
          className="atelier-card-media"
          data-ratio={collection.productImageAspectRatio}
          data-has-image={product.coverImageUrl ? "true" : "false"}
          style={cssRatio ? { aspectRatio: cssRatio } : undefined}
        >
          <Link
            href={productHref}
            className="atelier-card-media-link"
            aria-label={`View ${displayName}`}
          >
            {product.coverImageUrl ? (
              <StoreImage
                src={product.coverImageUrl}
                alt={`${displayName} — ${collection.name}`}
                sizes="(min-width: 1120px) 380px, (min-width: 640px) 46vw, 48vw"
                priority={priority}
                fit={collection.productImageFit}
                autoAspect={isAutoRatio}
                placeholderLabel={displayName}
              />
            ) : (
              <div className="atelier-card-spec-placeholder">
                <span
                  className="swatch-disc is-xl"
                  style={{ backgroundColor: swatch.hex }}
                  data-light={swatch.isLight ? "true" : "false"}
                  aria-hidden="true"
                />
                <span className="atelier-card-spec-title">{displayName}</span>
                <span className="atelier-card-spec-sub">
                  กำลังอัปเดตภาพสินค้า
                </span>
              </div>
            )}
          </Link>

          {!collection.purchasable ? (
            <span className="atelier-card-status" data-status="closed">
              ปิดรับพรีออเดอร์
            </span>
          ) : null}

          {collection.purchasable ? (
            <>
              {/* Mobile (< 640px) compact corner button opening bottom sheet */}
              <button
                type="button"
                className="atelier-quick-add-mobile"
                aria-label={`Quick Add ${displayName}`}
                onClick={() => setMobileModalOpen(true)}
              >
                <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>

              {/* Desktop (>= 640px) hover/focus bar opening rising in-card size tray */}
              {trayState === "closed" ? (
                <button
                  ref={toggleRef}
                  type="button"
                  className="atelier-quick-add-desktop"
                  aria-expanded="false"
                  aria-controls={trayId}
                  onClick={() => {
                    setTrayError("");
                    setTrayState("open");
                  }}
                >
                  <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>Quick Add</span>
                </button>
              ) : null}

              <AnimatePresence>
                {trayState !== "closed" ? (
                  <m.div
                    ref={trayRef}
                    id={trayId}
                    className="atelier-quick-tray"
                    role="region"
                    aria-label={`Quick add ${displayName}`}
                    initial={{ y: "100%" }}
                    animate={{ y: 0 }}
                    exit={{
                      y: "100%",
                      transition: { duration: 0.22, ease: EXIT_EASE }
                    }}
                    transition={{ duration: 0.34, ease: LUXURY_EASE }}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      {trayState === "added" && addedSize ? (
                        <m.div
                          key="added"
                          className="atelier-quick-tray-done"
                          role="status"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16, ease: LUXURY_EASE }}
                        >
                          <p className="atelier-quick-tray-status">
                            <Check
                              size={14}
                              strokeWidth={1.8}
                              aria-hidden="true"
                            />
                            <span>
                              Added {addedSize} · เพิ่มลงตะกร้าแล้ว
                            </span>
                          </p>
                          <div className="atelier-quick-tray-links">
                            <button
                              type="button"
                              className="atelier-quick-tray-link is-strong"
                              onClick={() => {
                                setTrayState("closed");
                                openBag({
                                  addedLabel: `${displayName} (${addedSize})`,
                                  rules
                                });
                              }}
                            >
                              Open Bag
                            </button>
                            <button
                              type="button"
                              className="atelier-quick-tray-link"
                              onClick={() => setTrayState("open")}
                            >
                              Add More
                            </button>
                            <button
                              type="button"
                              className="atelier-quick-tray-close"
                              aria-label="Close quick add"
                              onClick={() => setTrayState("closed")}
                            >
                              <X size={14} strokeWidth={1.5} aria-hidden="true" />
                            </button>
                          </div>
                        </m.div>
                      ) : (
                        <m.div
                          key="sizes"
                          className="atelier-quick-tray-body"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16, ease: LUXURY_EASE }}
                        >
                          <div className="atelier-quick-tray-head">
                            <span className="atelier-quick-tray-label">
                              Select Size
                            </span>
                            <button
                              type="button"
                              className="atelier-quick-tray-close"
                              aria-label="Close quick add"
                              onClick={() => {
                                setTrayState("closed");
                                setTrayError("");
                              }}
                            >
                              <X size={14} strokeWidth={1.5} aria-hidden="true" />
                            </button>
                          </div>

                          <div className="atelier-quick-tray-sizes">
                            {product.availableSizes.map((size) => {
                              const fee = sizeSurcharges[size] ?? 0;
                              return (
                                <button
                                  key={size}
                                  type="button"
                                  className="atelier-quick-size-chip"
                                  aria-label={
                                    fee > 0
                                      ? `Add size ${size}, plus ${fee} THB`
                                      : `Add size ${size}`
                                  }
                                  onClick={() => commitInlineSize(size, false)}
                                >
                                  <span>{size}</span>
                                  {fee > 0 ? (
                                    <span
                                      className="atelier-quick-size-fee"
                                      aria-hidden="true"
                                    >
                                      +{fee}
                                    </span>
                                  ) : null}
                                </button>
                              );
                            })}
                          </div>

                          {trayError ? (
                            <p className="atelier-quick-tray-error" role="alert">
                              {trayError}
                            </p>
                          ) : null}
                        </m.div>
                      )}
                    </AnimatePresence>
                  </m.div>
                ) : null}
              </AnimatePresence>
            </>
          ) : null}
        </div>

        <div className="atelier-card-meta">
          <div className="atelier-card-head">
            {headingLevel === "h2" ? (
              <h2 className="atelier-card-title">
                <Link href={productHref} className="atelier-card-title-link">
                  {displayName}
                </Link>
              </h2>
            ) : (
              <h3 className="atelier-card-title">
                <Link href={productHref} className="atelier-card-title-link">
                  {displayName}
                </Link>
              </h3>
            )}
            <p className="atelier-card-price">
              {formatThb(product.fromPriceThb)}
            </p>
          </div>

          <div className="atelier-card-subrow">
            <span className="atelier-card-swatch-pair">
              <span
                className="swatch-disc"
                style={{ backgroundColor: swatch.hex }}
                data-light={swatch.isLight ? "true" : "false"}
                aria-hidden="true"
              />
              <span>{collection.name}</span>
            </span>
            <span className="atelier-card-sizes-hint">
              {product.availableSizes.length > 1
                ? `${product.availableSizes[0]}–${product.availableSizes[product.availableSizes.length - 1]}`
                : product.availableSizes[0] ?? ""}
            </span>
          </div>
        </div>
      </article>

      {collection.purchasable ? (
        <QuickAddModal
          open={mobileModalOpen}
          onClose={() => setMobileModalOpen(false)}
          university={university}
          collection={collection}
          product={product}
          sizeSurcharges={sizeSurcharges}
          rules={rules}
        />
      ) : null}

      {pendingSwitchSize && cart.university ? (
        <UniversitySwitchModal
          currentUniversityName={`${formatEditorialTitle(cart.university.nameEn)} (${cart.university.nameTh})`}
          targetUniversityName={`${formatEditorialTitle(university.nameEn)} (${university.nameTh})`}
          confirmLabel="ล้างตะกร้าเดิมและเพิ่มสินค้านี้"
          onCancel={() => setPendingSwitchSize(null)}
          onConfirm={() => commitInlineSize(pendingSwitchSize, true)}
        />
      ) : null}
    </>
  );
}
