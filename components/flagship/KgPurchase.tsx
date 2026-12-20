"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { KgImage } from "@/components/flagship/KgImage";
import { KgSizeGuide } from "@/components/flagship/KgSizeGuide";
import { KgSwitchDialog } from "@/components/flagship/KgSwitchDialog";
import { useAddToCart } from "@/components/flagship/useAddToCart";
import { calculateJerseyPrice } from "@/lib/domain/pricing";
import { JERSEY_SIZES, type JerseySize } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";
import { displayTitle } from "@/lib/storefront/display";
import type { StoreOrderRules, StoreProductView } from "@/lib/storefront/types";

export type Colourway = {
  productId: string;
  name: string;
  colour: string;
  image: string | null;
  current: boolean;
};

type KgPurchaseProps = {
  view: StoreProductView;
  rules: StoreOrderRules;
  colourways: Colourway[];
};

export function KgPurchase({ view, rules, colourways }: KgPurchaseProps) {
  const { university, collection, product, sizeSurcharges, purchasable } = view;
  const [size, setSize] = useState<JerseySize | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState<{ size: JerseySize; quantity: number } | null>(
    null
  );
  const [needsSize, setNeedsSize] = useState(false);
  const sizesRef = useRef<HTMLDivElement | null>(null);

  const cart = useAddToCart(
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
      sizeSurcharges
    },
    rules
  );

  const enabled = new Set<JerseySize>(product.availableSizes);
  const offeredSizes = JERSEY_SIZES.filter((option) => enabled.has(option));
  const hasSurcharge = offeredSizes.some(
    (option) => (sizeSurcharges[option] ?? 0) > 0
  );

  const price = calculateJerseyPrice({
    basePriceThb: product.basePriceThb,
    size: size ?? offeredSizes[0] ?? "M",
    collectionSizeSurcharges: sizeSurcharges
  });
  const showingFee = size !== null && price.sizeSurchargeThb > 0;
  const lowest =
    offeredSizes.length > 0
      ? Math.min(
          ...offeredSizes.map(
            (option) => product.basePriceThb + (sizeSurcharges[option] ?? 0)
          )
        )
      : product.basePriceThb;
  const shownPrice = size ? price.unitPriceThb : lowest;
  const title = displayTitle(product.name);
  const colourName = displayTitle(product.color);
  const campusName = displayTitle(university.nameEn);

  function touch() {
    setAdded(null);
    cart.clearError();
  }

  function submit() {
    if (!size) {
      setNeedsSize(true);
      sizesRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      sizesRef.current
        ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
        ?.focus({ preventScroll: true });
      return;
    }
    if (cart.add(size, quantity)) {
      setAdded({ size, quantity });
    }
  }

  return (
    <div className="kg-buy">
      <div className="kg-buy-main">
        <header className="kg-buy-head">
          <p className="kg-crumb">
            <Link href={`/shop/${university.slug}`}>{campusName}</Link>
            <span className="kg-crumb-sep" aria-hidden="true" />
            <Link href={`/shop/${university.slug}/${collection.slug}`}>
              {collection.name}
            </Link>
          </p>
          <h1 className="kg-display kg-buy-title">{title}</h1>
          <p className="kg-buy-price" aria-live="polite">
            {!size && hasSurcharge ? "From " : ""}
            {formatThb(shownPrice)}
          </p>
          {showingFee ? (
            <p className="kg-buy-fee">
              {formatThb(price.basePriceThb)} plus{" "}
              {formatThb(price.sizeSurchargeThb)} for {size}
            </p>
          ) : null}
        </header>

        {colourways.length > 1 ? (
          <div className="kg-buy-block">
            <p className="kg-buy-label">
              Colour <span className="kg-buy-value">{colourName}</span>
            </p>
            <ul className="kg-colours">
              {colourways.map((item) => {
                const label = displayTitle(item.name);
                return (
                  <li key={item.productId}>
                    <Link
                      href={`/products/${encodeURIComponent(item.productId)}`}
                      className="kg-colour"
                      aria-current={item.current ? "page" : undefined}
                      aria-label={label}
                      title={label}
                      replace
                    >
                      <KgImage
                        src={item.image}
                        alt=""
                        sizes="64px"
                        className="kg-colour-img"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="kg-buy-label">
            Colour <span className="kg-buy-value">{colourName}</span>
          </p>
        )}

        {product.description ? (
          <p className="kg-buy-desc kg-th">{product.description}</p>
        ) : null}

        {!purchasable ? (
          <div className="kg-notice kg-notice-closed" role="status">
            <p className="kg-th">
              คอลเลกชันนี้ปิดรับพรีออเดอร์แล้ว ไม่สามารถเพิ่มลงตะกร้าได้
            </p>
            <Link href={`/shop/${university.slug}`} className="kg-link">
              Browse {campusName}
            </Link>
          </div>
        ) : null}

        <div className="kg-buy-block kg-sizes" ref={sizesRef}>
          <div className="kg-buy-label kg-sizes-legend">
            <span id="kg-size-label">
              Size <span className="kg-buy-value">{size ?? ""}</span>
            </span>
            <KgSizeGuide
              collectionName={collection.name}
              sizeChartImageUrl={collection.sizeChartImageUrl}
              sizeSurcharges={sizeSurcharges}
            />
          </div>
          <div
            className="kg-size-grid"
            role="group"
            aria-labelledby="kg-size-label"
          >
            {offeredSizes.map((option) => {
              const fee = sizeSurcharges[option] ?? 0;
              return (
                <button
                  key={option}
                  type="button"
                  className="kg-size-chip kg-size-chip-lg"
                  disabled={!purchasable}
                  aria-pressed={size === option}
                  aria-label={
                    fee > 0
                      ? `Size ${option}, plus ${fee} baht`
                      : `Size ${option}`
                  }
                  onClick={() => {
                    setSize(option);
                    setNeedsSize(false);
                    touch();
                  }}
                >
                  {option}
                  {fee > 0 ? (
                    <span className="kg-size-fee" aria-hidden="true">
                      +{fee}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {needsSize ? (
            <p className="kg-quick-error" role="alert">
              Select a size to continue.
            </p>
          ) : null}
        </div>

        {purchasable ? (
          <div className="kg-buy-block kg-qty-row">
            <p className="kg-buy-label" id="kg-qty-label">
              Quantity
            </p>
            <div className="kg-qty" role="group" aria-labelledby="kg-qty-label">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={quantity <= 1}
                onClick={() => {
                  setQuantity((value) => Math.max(1, value - 1));
                  touch();
                }}
              >
                −
              </button>
              <output aria-live="polite">{quantity}</output>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={quantity >= cart.maxQuantity}
                onClick={() => {
                  setQuantity((value) => Math.min(cart.maxQuantity, value + 1));
                  touch();
                }}
              >
                +
              </button>
            </div>
          </div>
        ) : null}

        {purchasable ? (
          <div className="kg-buy-cta">
            {cart.error ? (
              <p className="kg-quick-error" role="alert">
                {cart.error}
              </p>
            ) : null}
            {added ? (
              <div className="kg-added" role="status">
                <p>
                  Added: {title}, {added.size}
                  {added.quantity > 1 ? ` × ${added.quantity}` : ""}{" "}
                  <span className="kg-th kg-added-th">เพิ่มลงตะกร้าแล้ว</span>
                </p>
                <Link href="/cart" className="kg-btn kg-btn-solid kg-btn-block">
                  <span>View cart</span>
                </Link>
              </div>
            ) : null}
            <button
              type="button"
              className={`kg-btn ${added ? "kg-btn-line" : "kg-btn-solid"} kg-btn-block`}
              onClick={submit}
            >
              <span>
                {added ? "Add another" : size ? "Add to cart" : "Select a size"}
              </span>
              {size ? (
                <span>{formatThb(price.unitPriceThb * quantity)}</span>
              ) : null}
            </button>
          </div>
        ) : null}
      </div>

      <div className="kg-facts">
        <details open>
          <summary>Name and number</summary>
          <p className="kg-th">
            รวมสกรีนชื่อและหมายเลขทุกตัวในราคานี้ กรอกแยกทีละตัวในขั้นตอนถัดไป
          </p>
        </details>
        <details>
          <summary>Delivery</summary>
          <p className="kg-th">
            ค่าจัดส่งตัวแรก {formatThb(rules.shippingRates.firstItemThb)}{" "}
            ตัวถัดไปตัวละ {formatThb(rules.shippingRates.additionalItemThb)}{" "}
            รับเองที่จุดนัดรับไม่มีค่าใช้จ่าย
            {rules.quantityDiscount.enabled &&
            rules.quantityDiscount.fixedDiscountThb > 0
              ? ` สั่งครบ ${rules.quantityDiscount.minQuantity} ตัว ลด ${formatThb(rules.quantityDiscount.fixedDiscountThb)}`
              : ""}
            {rules.maxOrderQuantity !== null
              ? ` สูงสุด ${rules.maxOrderQuantity} ตัวต่อออเดอร์`
              : ""}
          </p>
        </details>
      </div>

      {cart.pendingSwitch && cart.cartCampus ? (
        <KgSwitchDialog
          currentCampus={displayTitle(cart.cartCampus.nameEn)}
          nextCampus={campusName}
          confirmLabel={`Start a ${campusName} cart`}
          onCancel={cart.cancelSwitch}
          onConfirm={() => {
            const pendingSize = cart.pendingSize;
            if (cart.confirmSwitch() && pendingSize) {
              setAdded({ size: pendingSize, quantity });
            }
          }}
        />
      ) : null}
    </div>
  );
}
