"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { Minus, Plus, X } from "lucide-react";
import { useBagDrawer } from "@/components/BagDrawerProvider";
import { useCart } from "@/components/CartProvider";
import { StoreImage } from "@/components/StoreImage";
import {
  AnimatedValue,
  EXIT_EASE,
  LUXURY_EASE
} from "@/components/storefront/StorefrontMotion";
import { UniversitySwitchModal } from "@/components/storefront/UniversitySwitchModal";
import { checkOrderQuantityBounds } from "@/lib/domain/cart";
import type { SizeSurchargeMap } from "@/lib/domain/catalog";
import { calculateJerseyPrice } from "@/lib/domain/pricing";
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

type QuickAddModalProps = {
  open: boolean;
  onClose: () => void;
  university: StoreUniversity;
  collection: {
    id: string;
    slug: string;
    name: string;
    purchasable: boolean;
  };
  product: StoreProductSummary;
  sizeSurcharges: SizeSurchargeMap;
  rules: StoreOrderRules;
};

export function QuickAddModal({
  open,
  onClose,
  university,
  collection,
  product,
  sizeSurcharges,
  rules
}: QuickAddModalProps) {
  const { cart, totalQuantity, addItem } = useCart();
  const { openBag } = useBagDrawer();

  const [selectedSize, setSelectedSize] = useState<JerseySize>(
    product.availableSizes[0] ?? "M"
  );
  const [quantity, setQuantity] = useState(1);
  const [errorMessage, setErrorMessage] = useState("");
  const [pendingSwitchConfirm, setPendingSwitchConfirm] = useState(false);

  const handleClose = () => {
    setSelectedSize(product.availableSizes[0] ?? "M");
    setQuantity(1);
    setErrorMessage("");
    setPendingSwitchConfirm(false);
    onClose();
  };

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  const activePrice = calculateJerseyPrice({
    basePriceThb: product.basePriceThb,
    size: selectedSize,
    collectionSizeSurcharges: sizeSurcharges
  });
  const lineTotalThb = activePrice.unitPriceThb * quantity;

  const isSameUniversityCart =
    !cart.university || cart.university.id === university.id;
  const existingQtyForCap = isSameUniversityCart ? totalQuantity : 0;
  const maxAllowedQty =
    rules.maxOrderQuantity !== null
      ? Math.max(1, rules.maxOrderQuantity - existingQtyForCap)
      : rules.serverMaxJerseys;

  const swatch = resolveGarmentSwatch(product.color, product.name, {
    preferName: true
  });

  function commitAdd(replaceCrossUniversityCart: boolean) {
    if (!collection.purchasable) return;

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
          productId: product.productId,
          name: product.name,
          color: product.color,
          basePriceThb: product.basePriceThb,
          availableSizes: product.availableSizes,
          coverImageUrl: product.coverImageUrl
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
    handleClose();
    openBag({
      addedLabel: `${formatEditorialTitle(product.name)} (${selectedSize})`,
      rules
    });
  }

  return (
    <>
      <AnimatePresence>
        {open ? (
          <m.div
            className="store-dialog-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-add-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              transition: { duration: 0.18, ease: EXIT_EASE }
            }}
            transition={{ duration: 0.22, ease: LUXURY_EASE }}
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                handleClose();
              }
            }}
          >
            <m.div
              className="quick-add-dialog"
              initial={{ opacity: 0, y: 36 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{
                opacity: 0,
                y: 28,
                transition: { duration: 0.2, ease: EXIT_EASE }
              }}
              transition={{ duration: 0.32, ease: LUXURY_EASE }}
            >
              <header className="quick-add-head">
                <div className="quick-add-preview">
                  <div className="quick-add-thumb">
                    {product.coverImageUrl ? (
                      <StoreImage
                        src={product.coverImageUrl}
                        alt={product.name}
                        sizes="64px"
                        fit="contain"
                      />
                    ) : (
                      <span
                        className="swatch-disc is-lg"
                        style={{ backgroundColor: swatch.hex }}
                        data-light={swatch.isLight ? "true" : "false"}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div>
                    <h2 id="quick-add-title" className="quick-add-title">
                      {formatEditorialTitle(product.name)}
                    </h2>
                    <p className="quick-add-sub">
                      {collection.name} ·{" "}
                      {formatEditorialTitle(university.nameEn)}
                    </p>
                    <p className="quick-add-price" aria-live="polite">
                      <AnimatedValue value={formatThb(activePrice.unitPriceThb)} />
                      {activePrice.sizeSurchargeThb > 0 ? (
                        <span className="quick-add-fee">
                          {` (+${formatThb(activePrice.sizeSurchargeThb)} ${selectedSize})`}
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="size-chart-close"
                  aria-label="Close quick add"
                  onClick={handleClose}
                >
                  <X size={18} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </header>

              <div className="quick-add-body">
                <div className="size-field">
                  <div className="size-field-head">
                    <span className="size-field-label" id="quick-size-label">
                      Select Size
                    </span>
                    <span className="size-field-value">{selectedSize}</span>
                  </div>

                  <div
                    className="size-list"
                    role="group"
                    aria-labelledby="quick-size-label"
                  >
                    {product.availableSizes.map((size) => {
                      const surcharge = sizeSurcharges[size] ?? 0;
                      const isSelected = selectedSize === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          className={`size-opt${isSelected ? " is-selected" : ""}`}
                          aria-pressed={isSelected}
                          aria-label={
                            surcharge > 0
                              ? `Size ${size}, plus ${surcharge} THB`
                              : `Size ${size}`
                          }
                          onClick={() => {
                            setSelectedSize(size);
                            setErrorMessage("");
                          }}
                        >
                          <span aria-hidden="true">{size}</span>
                          {surcharge > 0 ? (
                            <span className="size-opt-fee" aria-hidden="true">
                              +{surcharge}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="quick-add-qty-row">
                  <span className="qty-label">Quantity</span>
                  <div className="qty" role="group" aria-label="Quantity">
                    <button
                      type="button"
                      className="qty-btn"
                      disabled={quantity <= 1}
                      aria-label="Decrease quantity"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    >
                      <Minus size={14} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <span className="qty-value">{quantity}</span>
                    <button
                      type="button"
                      className="qty-btn"
                      disabled={quantity >= maxAllowedQty}
                      aria-label="Increase quantity"
                      onClick={() => setQuantity((q) => q + 1)}
                    >
                      <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {errorMessage ? (
                  <p className="form-alert" role="alert">
                    {errorMessage}
                  </p>
                ) : null}
              </div>

              <footer className="quick-add-foot">
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={() => commitAdd(false)}
                >
                  Add to Bag — {formatThb(lineTotalThb)}
                </button>
                <Link
                  href={`/products/${encodeURIComponent(product.productId)}`}
                  className="quick-add-detail-link"
                  onClick={handleClose}
                >
                  ดูรายละเอียดสินค้า รูปเต็ม และเปลี่ยนมหาวิทยาลัย
                </Link>
              </footer>
            </m.div>
          </m.div>
        ) : null}
      </AnimatePresence>

      {pendingSwitchConfirm && cart.university ? (
        <UniversitySwitchModal
          currentUniversityName={`${formatEditorialTitle(cart.university.nameEn)} (${cart.university.nameTh})`}
          targetUniversityName={`${formatEditorialTitle(university.nameEn)} (${university.nameTh})`}
          confirmLabel="ล้างตะกร้าเดิมและเพิ่มสินค้านี้"
          onCancel={() => setPendingSwitchConfirm(false)}
          onConfirm={() => commitAdd(true)}
        />
      ) : null}
    </>
  );
}
