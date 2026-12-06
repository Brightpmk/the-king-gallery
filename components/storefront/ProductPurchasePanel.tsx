"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Check,
  Lock,
  Minus,
  Plus,
  ShoppingBag
} from "lucide-react";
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
  const [addedBanner, setAddedBanner] = useState<{
    size: JerseySize;
    quantity: number;
  } | null>(null);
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

    const coverImageUrl = product.images[0] ?? null;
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
          coverImageUrl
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
    setAddedBanner({ size: selectedSize, quantity });
    setQuantity(1);
  }

  return (
    <div className="pdp-panel">
      <header className="pdp-header">
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
          <span className="eyebrow">{collection.name}</span>
          <span className="status-pill">{product.color}</span>
          {!purchasable ? (
            <span className="status-pill status-pill-closed">
              <Lock size={12} strokeWidth={1.75} aria-hidden="true" />
              <span>ปิดรับพรีออเดอร์</span>
            </span>
          ) : null}
        </div>

        <h1 className="display-lg">{product.name}</h1>

        {product.description ? (
          <p className="th-body flush-bottom">{product.description}</p>
        ) : null}

        <div className="pdp-price-row" aria-live="polite">
          <span className="pdp-price-main">
            {formatThb(activePrice.unitPriceThb)}
          </span>
          {activePrice.sizeSurchargeThb > 0 && selectedSize ? (
            <span className="pdp-price-sub">
              (ราคาเสื้อ {formatThb(activePrice.basePriceThb)} + ไซส์{" "}
              {selectedSize} {formatThb(activePrice.sizeSurchargeThb)})
            </span>
          ) : (
            <span className="pdp-price-sub">รวมสกรีนชื่อและหมายเลขทุกตัว</span>
          )}
        </div>
      </header>

      {!purchasable ? (
        <div className="store-notice store-notice-warn" role="status">
          <Lock
            size={18}
            strokeWidth={1.75}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: "2px" }}
          />
          <div>
            <p className="th-label flush-bottom">
              คอลเลกชันนี้ปิดรับพรีออเดอร์แล้ว
            </p>
            <p className="th-helper flush-bottom">
              คุณสามารถดูรายละเอียดดีไซน์และตารางไซส์ได้ แต่ไม่สามารถสั่งซื้อเพิ่มได้ในขณะนี้
            </p>
          </div>
        </div>
      ) : null}

      {/* Size Selector */}
      <fieldset>
        <div className="pdp-field-head">
          <legend className="store-label">
            เลือกไซส์ {selectedSize ? `— ${selectedSize}` : ""}
          </legend>
          <SizeChartModal
            collectionName={collection.name}
            sizeChartImageUrl={collection.sizeChartImageUrl}
            sizeSurcharges={sizeSurcharges}
          />
        </div>

        <div className="pdp-size-grid" role="radiogroup" aria-label="ไซส์เสื้อ">
          {JERSEY_SIZES.map((size) => {
            const enabled = enabledSet.has(size);
            const isSelected = selectedSize === size;
            const fee = sizeSurcharges[size] ?? 0;

            return (
              <button
                key={size}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={!enabled || !purchasable}
                data-selected={isSelected ? "true" : "false"}
                className="pdp-size-tile"
                onClick={() => {
                  setSelectedSize(size);
                  setErrorMessage("");
                  setAddedBanner(null);
                }}
              >
                <span>{size}</span>
                {enabled && fee > 0 ? (
                  <span className="pdp-size-fee">{`+${formatThb(fee)}`}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Quantity & Add to Cart */}
      {purchasable ? (
        <>
          <div className="pdp-qty-row">
            <div>
              <span className="store-label" style={{ display: "block" }}>
                จำนวน (ตัว)
              </span>
              <span className="caption">
                กรอกชื่อและเบอร์สกรีนแยกทีละตัวในขั้นตอนถัดไป
              </span>
            </div>

            <div className="qty-stepper" role="group" aria-label="ปรับจำนวนเสื้อ">
              <button
                type="button"
                className="qty-stepper-btn"
                aria-label="ลดจำนวน"
                disabled={quantity <= 1}
                onClick={() => {
                  setQuantity((q) => Math.max(1, q - 1));
                  setErrorMessage("");
                }}
              >
                <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <span className="qty-stepper-value" aria-live="polite">
                {quantity}
              </span>
              <button
                type="button"
                className="qty-stepper-btn"
                aria-label="เพิ่มจำนวน"
                disabled={
                  rules.maxOrderQuantity !== null &&
                  existingQtyForCap + quantity >= rules.maxOrderQuantity
                }
                onClick={() => {
                  setQuantity((q) => q + 1);
                  setErrorMessage("");
                }}
              >
                <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>

          {rules.maxOrderQuantity !== null ? (
            <p className="caption flush-bottom">
              จำกัดสูงสุด {rules.maxOrderQuantity} ตัวต่อคำสั่งซื้อ
            </p>
          ) : null}

          {errorMessage ? (
            <div className="store-notice store-notice-bad" role="alert">
              <span className="th-helper flush-bottom">{errorMessage}</span>
            </div>
          ) : null}

          <button
            type="button"
            className="btn-primary btn-full th-cta"
            disabled={!selectedSize}
            onClick={() => commitAdd(false)}
          >
            <ShoppingBag size={17} strokeWidth={1.75} aria-hidden="true" />
            <span>
              เพิ่มลงตะกร้า — {formatThb(lineTotalThb)}
            </span>
          </button>

          {addedBanner ? (
            <div className="pdp-added-card" role="status">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Check size={17} strokeWidth={2} aria-hidden="true" />
                <span className="th-label">
                  เพิ่ม {product.name} ({product.color}) ไซส์ {addedBanner.size}{" "}
                  จำนวน {addedBanner.quantity} ตัว ลงตะกร้าแล้ว
                </span>
              </div>
              <div className="pdp-added-actions">
                <Link href="/cart" className="btn-primary th-cta">
                  <span>ดูตะกร้าและสกรีนเสื้อ</span>
                  <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
                </Link>
                <Link
                  href={`/shop/${university.slug}/${collection.slug}`}
                  className="btn-secondary th-cta"
                >
                  เลือกสินค้าเพิ่ม
                </Link>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <Link
          href={`/shop/${university.slug}`}
          className="btn-secondary btn-full th-cta"
        >
          กลับไปดูคอลเลกชันอื่นของ {university.nameEn}
        </Link>
      )}

      {/* Shipping & Promotion Metadata */}
      <div className="pdp-meta-notes">
        <p className="th-helper flush-bottom">
          • พรีออเดอร์สั่งผลิตตามออเดอร์ — สกรีนชื่อ (A–Z, 0–9 สูงสุด 15 ตัวอักษร)
          และหมายเลขทุกตัวโดยไม่มีค่าใช้จ่ายเพิ่ม
        </p>
        <p className="th-helper flush-bottom">
          • จัดส่งตัวแรก {formatThb(rules.shippingRates.firstItemThb)} ตัวถัดไปตัวละ{" "}
          {formatThb(rules.shippingRates.additionalItemThb)} (หรือรับที่จุดนัดรับมหาวิทยาลัยฟรี
          หากเปิดให้บริการ)
        </p>
        {rules.quantityDiscount.enabled &&
        rules.quantityDiscount.fixedDiscountThb > 0 ? (
          <p className="th-helper flush-bottom">
            • โปรโมชันพิเศษ: สั่งครบ {rules.quantityDiscount.minQuantity}{" "}
            ตัวขึ้นไป ลดทันที{" "}
            {formatThb(rules.quantityDiscount.fixedDiscountThb)} ต่อออเดอร์
          </p>
        ) : null}
      </div>

      {pendingSwitchConfirm && cart.university ? (
        <UniversitySwitchModal
          currentUniversityName={`${cart.university.nameTh} (${cart.university.nameEn})`}
          targetUniversityName={`${university.nameTh} (${university.nameEn})`}
          confirmLabel="ล้างตะกร้าเดิมและเพิ่มสินค้านี้"
          onCancel={() => setPendingSwitchConfirm(false)}
          onConfirm={() => commitAdd(true)}
        />
      ) : null}
    </div>
  );
}
