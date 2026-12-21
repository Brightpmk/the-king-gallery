"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { Minus, Plus } from "lucide-react";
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
  resolveDisplayColourLabel,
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

const FOCUSABLE =
  'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Quick Add — focused single-product panel for the exact garment and colourway
 * opened from a catalog card: centered dialog on tablet/desktop, bottom sheet
 * on phones. Colourway and university switching remain on the full Product
 * Detail page.
 */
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

  const [chosenSize, setChosenSize] = useState<JerseySize | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [errorMessage, setErrorMessage] = useState("");
  const [pendingSwitchConfirm, setPendingSwitchConfirm] = useState(false);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const selectedSize: JerseySize =
    chosenSize && product.availableSizes.includes(chosenSize)
      ? chosenSize
      : (product.availableSizes[0] ?? "M");

  const isSameUniversityCart =
    !cart.university || cart.university.id === university.id;
  const existingQtyForCap = isSameUniversityCart ? totalQuantity : 0;
  const maxAllowedQty =
    rules.maxOrderQuantity !== null
      ? Math.max(1, rules.maxOrderQuantity - existingQtyForCap)
      : rules.serverMaxJerseys;
  const qty = Math.min(quantity, maxAllowedQty);

  const activePrice = calculateJerseyPrice({
    basePriceThb: product.basePriceThb,
    size: selectedSize,
    collectionSizeSurcharges: sizeSurcharges
  });
  const lineTotalThb = activePrice.unitPriceThb * qty;

  const productTitle = formatEditorialTitle(product.name);
  const colourLabel = resolveDisplayColourLabel(product.color, product.name);
  const swatch = resolveGarmentSwatch(product.color, product.name, {
    preferName: true
  });
  const productHref = `/products/${encodeURIComponent(product.productId)}`;

  const handleClose = useCallback(() => {
    setChosenSize(null);
    setQuantity(1);
    setErrorMessage("");
    setPendingSwitchConfirm(false);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    returnFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      panelRef.current?.focus({ preventScroll: true });
    }, 30);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      returnFocusRef.current?.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open || pendingSwitchConfirm) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        handleClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const nodes = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)
      ).filter((node) => node.offsetParent !== null);
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (!first || !last) return;
      const current = document.activeElement;
      if (event.shiftKey && (current === first || current === panelRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, pendingSwitchConfirm, handleClose]);

  function commitAdd(replaceCrossUniversityCart: boolean) {
    if (!collection.purchasable) return;

    const baseCount = replaceCrossUniversityCart ? 0 : existingQtyForCap;
    const capCheck = checkOrderQuantityBounds({
      nextTotalQuantity: baseCount + qty,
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
        quantity: qty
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
      addedLabel: `${productTitle} (${selectedSize})`,
      rules
    });
  }

  const isSheet =
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 639px)").matches;

  return (
    <>
      <AnimatePresence>
        {open ? (
          <m.div
            className="store-dialog-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              transition: { duration: 0.2, ease: EXIT_EASE }
            }}
            transition={{ duration: 0.28, ease: LUXURY_EASE }}
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                handleClose();
              }
            }}
          >
            <m.div
              ref={panelRef}
              className="qa-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby="quick-add-title"
              tabIndex={-1}
              initial={isSheet ? { y: "100%" } : { opacity: 0, y: 14 }}
              animate={isSheet ? { y: 0 } : { opacity: 1, y: 0 }}
              exit={
                isSheet
                  ? {
                      y: "100%",
                      transition: { duration: 0.26, ease: EXIT_EASE }
                    }
                  : {
                      opacity: 0,
                      y: 8,
                      transition: { duration: 0.2, ease: EXIT_EASE }
                    }
              }
              transition={{ duration: isSheet ? 0.44 : 0.34, ease: LUXURY_EASE }}
            >
              <header className="qa-head">
                <h2 id="quick-add-title" className="qa-title">
                  Quick Add
                </h2>
                <button
                  type="button"
                  className="qa-close"
                  onClick={handleClose}
                >
                  Close
                </button>
              </header>

              <div className="qa-body">
                <div className="qa-product-row">
                  <div className="qa-product-media">
                    {product.coverImageUrl ? (
                      <StoreImage
                        src={product.coverImageUrl}
                        alt={`${productTitle} — ${colourLabel}`}
                        sizes="96px"
                        fit="contain"
                      />
                    ) : (
                      <span
                        className="swatch-disc is-xl"
                        style={{ backgroundColor: swatch.hex }}
                        data-light={swatch.isLight ? "true" : "false"}
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  <div className="qa-identity">
                    <p className="qa-eyebrow">
                      {formatEditorialTitle(university.nameEn)} ·{" "}
                      {collection.name}
                    </p>
                    <p className="qa-name">{productTitle}</p>
                    <p className="qa-colour">Colour: {colourLabel}</p>
                    <p className="qa-price" aria-live="polite">
                      <AnimatedValue
                        value={formatThb(activePrice.unitPriceThb)}
                      />
                      {activePrice.sizeSurchargeThb > 0 ? (
                        <span className="qa-fee">
                          {` (+${formatThb(activePrice.sizeSurchargeThb)} ${selectedSize})`}
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>

                <div className="qa-field">
                  <p className="qa-label" id="quick-size-label">
                    Size: <span className="qa-label-value">{selectedSize}</span>
                  </p>
                  <div
                    className="qa-sizes"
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
                          className={`qa-size${isSelected ? " is-selected" : ""}`}
                          aria-pressed={isSelected}
                          aria-label={
                            surcharge > 0
                              ? `Size ${size}, plus ${surcharge} THB`
                              : `Size ${size}`
                          }
                          onClick={() => {
                            setChosenSize(size);
                            setErrorMessage("");
                          }}
                        >
                          <span aria-hidden="true">{size}</span>
                          {surcharge > 0 ? (
                            <span className="qa-size-fee" aria-hidden="true">
                              +{surcharge}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="qa-qty-row">
                  <span className="qa-label" id="quick-qty-label">
                    Quantity
                  </span>
                  <div
                    className="qty is-compact"
                    role="group"
                    aria-labelledby="quick-qty-label"
                  >
                    <button
                      type="button"
                      className="qty-btn"
                      disabled={qty <= 1}
                      aria-label="Decrease quantity"
                      onClick={() => setQuantity(Math.max(1, qty - 1))}
                    >
                      <Minus size={14} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <span className="qty-value" aria-live="polite">
                      {qty}
                    </span>
                    <button
                      type="button"
                      className="qty-btn"
                      disabled={qty >= maxAllowedQty}
                      aria-label="Increase quantity"
                      onClick={() => setQuantity(qty + 1)}
                    >
                      <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                  <span className="qa-total">
                    <AnimatedValue value={formatThb(lineTotalThb)} />
                  </span>
                </div>

                {errorMessage ? (
                  <p className="form-alert" role="alert">
                    {errorMessage}
                  </p>
                ) : null}
              </div>

              <footer className="qa-foot">
                <Link
                  href={productHref}
                  className="qa-btn qa-btn-secondary"
                  onClick={handleClose}
                >
                  View Details
                </Link>
                <button
                  type="button"
                  className="qa-btn qa-btn-primary"
                  onClick={() => commitAdd(false)}
                >
                  Add to Bag
                </button>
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
