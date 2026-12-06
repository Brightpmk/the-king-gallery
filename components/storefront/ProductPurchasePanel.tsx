"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/CartProvider";
import { SizeChartModal } from "@/components/storefront/SizeChartModal";
import { UniversitySwitchModal } from "@/components/storefront/UniversitySwitchModal";
import { checkOrderQuantityBounds } from "@/lib/domain/cart";
import { calculateJerseyPrice } from "@/lib/domain/pricing";
import { JERSEY_SIZES, type JerseySize } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";
import type { StoreOrderRules, StoreProductView } from "@/lib/storefront/types";

type ProductPurchasePanelProps = {
  view: StoreProductView;
  rules: StoreOrderRules;
};

export function ProductPurchasePanel({
  view,
  rules
}: ProductPurchasePanelProps) {
  const { university, collection, product, sizeSurcharges, purchasable } = view;
  const { cart, totalQuantity, addItem } = useCart();

  const [selectedSize, setSelectedSize] = useState<JerseySize | null>(
    product.availableSizes[0] ?? null
  );
  const [quantity, setQuantity] = useState(1);
  const [errorMessage, setErrorMessage] = useState("");
  const [added, setAdded] = useState(false);
  const [pendingSwitchConfirm, setPendingSwitchConfirm] = useState(false);

  const enabledSet = new Set<JerseySize>(product.availableSizes);

  const activePrice = selectedSize
    ? calculateJerseyPrice({
        basePriceThb: product.basePriceThb,
        size: selectedSize,
        collectionSizeSurcharges: sizeSurcharges
      })
    : {
        basePriceThb: product.basePriceThb,
        sizeSurchargeThb: 0,
        unitPriceThb: product.basePriceThb,
        lineTotalThb: product.basePriceThb
      };

  const lineTotalThb = activePrice.unitPriceThb * quantity;
  const isSameUniversityCart =
    !cart.university || cart.university.id === university.id;
  const existingQtyForCap = isSameUniversityCart ? totalQuantity : 0;

  const maxAllowedQty =
    rules.maxOrderQuantity !== null
      ? Math.max(1, rules.maxOrderQuantity - existingQtyForCap)
      : rules.serverMaxJerseys;

  function commitAdd(replaceCrossUniversityCart: boolean) {
    if (!purchasable || !selectedSize) {
      return;
    }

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
          coverImageUrl: product.images[0] ?? null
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
    setAdded(true);
  }

  return (
    <>
      <div className="detail-body">
        <p className="eyebrow">
          {university.nameEn} · {collection.name}
        </p>
        <h1 className="display-lg detail-title">{product.name}</h1>
        <p className="detail-name">{product.color}</p>
        {product.description ? (
          <p className="body-sm flush-bottom">{product.description}</p>
        ) : null}

        <p className="detail-price" aria-live="polite">
          {formatThb(activePrice.unitPriceThb)}
        </p>
        {activePrice.sizeSurchargeThb > 0 && selectedSize ? (
          <p className="price-note">
            {`${formatThb(activePrice.basePriceThb)} + ${formatThb(activePrice.sizeSurchargeThb)} for ${selectedSize}`}
          </p>
        ) : null}

        {!purchasable ? (
          <div className="form-notice is-warn" role="status" style={{ marginTop: "12px" }}>
            <p className="th-helper flush-bottom">
              คอลเลกชันนี้ปิดรับพรีออเดอร์แล้ว ไม่สามารถเพิ่มลงตะกร้าได้
            </p>
          </div>
        ) : null}

        <div className="size-field detail-field">
          <div className="size-field-head">
            <span className="size-field-label" id="detail-size-label">
              Size
            </span>
            <div className="size-field-tools">
              {selectedSize ? (
                <span className="size-field-value">{selectedSize}</span>
              ) : null}
              <SizeChartModal
                collectionName={collection.name}
                sizeChartImageUrl={collection.sizeChartImageUrl}
                sizeSurcharges={sizeSurcharges}
                className="is-inline"
              />
            </div>
          </div>

          <div
            className="size-list"
            role="group"
            aria-labelledby="detail-size-label"
          >
            {JERSEY_SIZES.map((option) => {
              const enabled = enabledSet.has(option);
              const isSelected = selectedSize === option;
              const optionSurcharge = sizeSurcharges[option] ?? 0;

              return (
                <button
                  key={option}
                  type="button"
                  disabled={!enabled || !purchasable}
                  className={`size-opt${isSelected ? " is-selected" : ""}`}
                  aria-pressed={isSelected}
                  aria-label={
                    optionSurcharge > 0
                      ? `Size ${option}, plus ${optionSurcharge} THB`
                      : `Size ${option}`
                  }
                  onClick={() => {
                    setSelectedSize(option);
                    setAdded(false);
                    setErrorMessage("");
                  }}
                >
                  <span aria-hidden="true">{option}</span>
                  {enabled && optionSurcharge > 0 ? (
                    <span className="size-opt-fee" aria-hidden="true">
                      {`+${optionSurcharge}`}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <p className="size-note">
            รวมสกรีนชื่อและหมายเลขทุกตัว (กรอกแยกทีละตัวในขั้นตอนถัดไป) · ค่าจัดส่งตัวแรก{" "}
            {formatThb(rules.shippingRates.firstItemThb)} ตัวถัดไปตัวละ{" "}
            {formatThb(rules.shippingRates.additionalItemThb)}
            {rules.quantityDiscount.enabled &&
            rules.quantityDiscount.fixedDiscountThb > 0
              ? ` · สั่งครบ ${rules.quantityDiscount.minQuantity} ตัว ลด ${formatThb(rules.quantityDiscount.fixedDiscountThb)}`
              : ""}
            {rules.maxOrderQuantity !== null
              ? ` · สูงสุด ${rules.maxOrderQuantity} ตัว/ออเดอร์`
              : ""}
          </p>
        </div>

        {purchasable ? (
          <div className="detail-field detail-qty-row">
            <span className="qty-label">Quantity</span>
            <div className="qty" role="group" aria-label={`Quantity for ${product.name}`}>
              <button
                className="qty-btn"
                type="button"
                disabled={quantity <= 1}
                onClick={() => {
                  setQuantity((v) => Math.max(1, v - 1));
                  setAdded(false);
                  setErrorMessage("");
                }}
                aria-label="Decrease quantity"
              >
                −
              </button>
              <input
                className="qty-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={maxAllowedQty}
                value={quantity}
                aria-label={`Quantity for ${product.name}`}
                onChange={(event) => {
                  if (event.target.value === "") return;
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) {
                    setQuantity(
                      Math.min(maxAllowedQty, Math.max(1, Math.floor(next)))
                    );
                    setAdded(false);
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
                onClick={() => {
                  setQuantity((v) => v + 1);
                  setAdded(false);
                  setErrorMessage("");
                }}
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>
          </div>
        ) : null}

        {errorMessage ? (
          <p className="form-alert" role="alert" style={{ marginTop: "12px" }}>
            {errorMessage}
          </p>
        ) : null}
      </div>

      {purchasable ? (
        <div className="action-bar">
          <div className="action-bar-inner">
            <dl className="action-bar-total">
              <dt>
                {selectedSize
                  ? quantity > 1
                    ? `${quantity} × ${selectedSize}`
                    : selectedSize
                  : "Total"}
              </dt>
              <dd>{formatThb(lineTotalThb)}</dd>
            </dl>

            <div className="action-bar-row">
              {added ? (
                <>
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={() => commitAdd(false)}
                  >
                    Add more
                  </button>
                  <Link className="btn btn-primary" href="/cart">
                    View cart
                  </Link>
                </>
              ) : (
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={!selectedSize}
                  onClick={() => commitAdd(false)}
                >
                  Add to cart
                </button>
              )}
            </div>
          </div>

          {added ? (
            <p className="detail-added" role="status">
              เพิ่มลงตะกร้าเรียบร้อยแล้ว
            </p>
          ) : null}
        </div>
      ) : (
        <div className="action-bar">
          <div className="action-bar-inner">
            <dl className="action-bar-total">
              <dt>Status</dt>
              <dd>ปิดรับพรีออเดอร์</dd>
            </dl>
            <div className="action-bar-row">
              <Link
                className="btn btn-secondary is-thai"
                href={`/shop/${university.slug}`}
              >
                กลับไปดูคอลเลกชันอื่น
              </Link>
            </div>
          </div>
        </div>
      )}

      {pendingSwitchConfirm && cart.university ? (
        <UniversitySwitchModal
          currentUniversityName={`${cart.university.nameEn} (${cart.university.nameTh})`}
          targetUniversityName={`${university.nameEn} (${university.nameTh})`}
          confirmLabel="ล้างตะกร้าเดิมและเพิ่มสินค้านี้"
          onCancel={() => setPendingSwitchConfirm(false)}
          onConfirm={() => commitAdd(true)}
        />
      ) : null}
    </>
  );
}
