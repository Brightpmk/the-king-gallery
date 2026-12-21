"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, ShoppingBag, X } from "lucide-react";
import { useCart } from "@/components/CartProvider";
import { StoreImage } from "@/components/StoreImage";
import {
  checkOrderQuantityBounds,
  getUniversityCartQuantity,
  getUniversityCartSubtotalThb,
  type CartLine,
  type UniversityCart
} from "@/lib/domain/cart";
import {
  calculateQuantityDiscountThb,
  calculateShippingFeeThb
} from "@/lib/domain/pricing";
import { isJerseySize, type JerseySize } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";
import type {
  StoreCartProductStatus,
  StoreCartValidationResponse,
  StoreOrderRules
} from "@/lib/storefront/types";

type CartViewProps = {
  initialRules: StoreOrderRules;
};

type LineIssue =
  | { kind: "unavailable"; message: string }
  | { kind: "closed"; message: string }
  | { kind: "invalid_size"; message: string }
  | { kind: "wrong_university"; message: string };

export function CartView({ initialRules }: CartViewProps) {
  const {
    hydrated,
    universityCarts,
    totalQuantity,
    updateQuantity,
    updateSize,
    removeLine,
    syncCatalogSnapshots,
    clearUniversityCart
  } = useCart();

  const [rules, setRules] = useState<StoreOrderRules>(initialRules);
  const [liveProducts, setLiveProducts] = useState<Record<
    string,
    StoreCartProductStatus
  > | null>(null);
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [priceNotice, setPriceNotice] = useState(false);
  const [confirmClearUniId, setConfirmClearUniId] = useState<string | null>(
    null
  );
  const [limitFeedbackByUni, setLimitFeedbackByUni] = useState<
    Record<string, string>
  >({});

  const productIdsKey = useMemo(() => {
    const unique = new Set<string>();
    for (const uCart of universityCarts) {
      for (const line of uCart.lines) {
        unique.add(line.productId);
      }
    }
    return Array.from(unique).sort().join(",");
  }, [universityCarts]);

  useEffect(() => {
    if (!hydrated || !productIdsKey) {
      return;
    }

    const productIds = productIdsKey.split(",");
    let cancelled = false;

    async function validateCart() {
      setValidating(true);
      setValidationError("");

      try {
        const response = await fetch("/api/cart/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productIds }),
          cache: "no-store"
        });
        const payload = (await response.json().catch(() => ({}))) as Partial<
          StoreCartValidationResponse & { message?: string }
        >;

        if (cancelled) return;

        if (!response.ok || !payload.ok || !payload.products || !payload.rules) {
          setValidationError(
            payload.message ||
              "ไม่สามารถตรวจสอบสถานะสินค้าล่าสุดได้ กรุณาลองรีเฟรชอีกครั้ง"
          );
          return;
        }

        const anyPriceChanged = universityCarts.some((uCart) =>
          uCart.lines.some((line) => {
            const live = payload.products?.[line.productId];
            if (!live || live.status === "unavailable") return false;
            const nextSurcharge = live.sizeSurcharges[line.size] ?? 0;
            return live.basePriceThb + nextSurcharge !== line.unitPriceThb;
          })
        );

        setRules(payload.rules);
        setLiveProducts(payload.products);
        syncCatalogSnapshots(payload.products);
        if (anyPriceChanged) {
          setPriceNotice(true);
        }
      } catch {
        if (!cancelled) {
          setValidationError(
            "ไม่สามารถเชื่อมต่อเพื่อตรวจสอบสถานะสินค้าล่าสุดได้ กรุณาลองใหม่อีกครั้ง"
          );
        }
      } finally {
        if (!cancelled) {
          setValidating(false);
        }
      }
    }

    void validateCart();
    return () => {
      cancelled = true;
    };
    // Intentionally keyed on hydrated + distinct productIdsKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, productIdsKey, syncCatalogSnapshots]);

  const activeLiveProducts = productIdsKey ? liveProducts : null;
  const activeValidationError = productIdsKey ? validationError : "";

  function getLineIssue(
    uCart: UniversityCart,
    line: CartLine
  ): LineIssue | null {
    if (!activeLiveProducts) return null;
    const live = activeLiveProducts[line.productId];
    if (!live || live.status === "unavailable") {
      return {
        kind: "unavailable",
        message: "สินค้านี้ไม่เปิดจำหน่ายแล้ว กรุณาลบออกจากตะกร้า"
      };
    }
    if (live.status === "closed") {
      return {
        kind: "closed",
        message: `คอลเลกชัน "${live.collection.name}" ปิดรับพรีออเดอร์แล้ว กรุณาลบรายการนี้ออก`
      };
    }
    if (live.university.id !== uCart.university.id) {
      return {
        kind: "wrong_university",
        message: "สินค้านี้ไม่ได้อยู่ในมหาวิทยาลัยเดียวกับตะกร้านี้ กรุณาลบออก"
      };
    }
    if (!live.availableSizes.includes(line.size)) {
      return {
        kind: "invalid_size",
        message: `ไซส์ ${line.size} ไม่เปิดจำหน่ายแล้ว กรุณาเปลี่ยนไซส์หรือลบรายการนี้ออก`
      };
    }
    return null;
  }

  function clearUniFeedback(uniId: string) {
    setLimitFeedbackByUni((prev) => {
      if (!prev[uniId]) return prev;
      const next = { ...prev };
      delete next[uniId];
      return next;
    });
  }

  function handleStepQuantity(
    uCart: UniversityCart,
    line: CartLine,
    delta: number
  ) {
    const uniId = uCart.university.id;
    clearUniFeedback(uniId);
    const nextLineQty = line.instanceIds.length + delta;

    if (delta > 0) {
      const uniTotal = getUniversityCartQuantity(uCart);
      const check = checkOrderQuantityBounds({
        nextTotalQuantity: uniTotal + delta,
        maxOrderQuantity: rules.maxOrderQuantity,
        serverMaxJerseys: rules.serverMaxJerseys
      });
      if (!check.ok) {
        setLimitFeedbackByUni((prev) => ({
          ...prev,
          [uniId]: check.message
        }));
        return;
      }
    }

    updateQuantity(uniId, line.lineId, nextLineQty);
  }

  function handleSizeChange(
    uCart: UniversityCart,
    line: CartLine,
    nextSizeRaw: string
  ) {
    clearUniFeedback(uCart.university.id);
    if (!isJerseySize(nextSizeRaw)) return;
    updateSize(uCart.university.id, line.lineId, nextSizeRaw as JerseySize);
  }

  if (!hydrated) {
    return (
      <div className="cart-list" aria-busy="true">
        {[0, 1].map((key) => (
          <div
            key={key}
            className="skeleton-block"
            style={{ height: "136px", width: "100%" }}
          />
        ))}
      </div>
    );
  }

  if (universityCarts.length === 0) {
    return (
      <div className="state">
        <span className="state-mark" aria-hidden="true">
          <ShoppingBag size={20} strokeWidth={1.5} />
        </span>
        <h2>ตะกร้าสินค้ายังว่างอยู่</h2>
        <p>เลือกมหาวิทยาลัยและคอลเลกชันเพื่อเพิ่มเสื้อเจอร์ซีย์ลงตะกร้า</p>
        <Link href="/" className="btn btn-primary btn-sm is-thai">
          เลือกมหาวิทยาลัย
        </Link>
      </div>
    );
  }

  const isMultiUniversity = universityCarts.length > 1;

  function renderUniversitySection(uCart: UniversityCart) {
    const uniId = uCart.university.id;
    const uniEn = formatEditorialTitle(uCart.university.nameEn);
    const uniQty = getUniversityCartQuantity(uCart);
    const uniSubtotal = getUniversityCartSubtotalThb(uCart);

    const lineIssues = new Map<string, LineIssue>();
    for (const line of uCart.lines) {
      const issue = getLineIssue(uCart, line);
      if (issue) {
        lineIssues.set(line.lineId, issue);
      }
    }

    const quantityCapCheck = checkOrderQuantityBounds({
      nextTotalQuantity: uniQty,
      maxOrderQuantity: rules.maxOrderQuantity,
      serverMaxJerseys: rules.serverMaxJerseys
    });

    const discountThb = calculateQuantityDiscountThb(
      uniQty,
      uniSubtotal,
      rules.quantityDiscount
    );
    const netMerchandiseThb = uniSubtotal - discountThb;
    const estimatedShippingThb = calculateShippingFeeThb(
      uniQty,
      "shipping",
      rules.shippingRates
    );
    const remainingForDiscount =
      rules.quantityDiscount.enabled &&
      rules.quantityDiscount.fixedDiscountThb > 0 &&
      uniQty < rules.quantityDiscount.minQuantity
        ? rules.quantityDiscount.minQuantity - uniQty
        : 0;

    const hasBlockingIssues =
      lineIssues.size > 0 ||
      !quantityCapCheck.ok ||
      Boolean(activeValidationError);

    const limitFeedback = limitFeedbackByUni[uniId] ?? "";
    const isConfirmingClear = confirmClearUniId === uniId;
    const checkoutHref = `/checkout/customize?university=${encodeURIComponent(uCart.university.slug)}`;

    return (
      <section
        key={uniId}
        className={isMultiUniversity ? "cart-uni-section" : undefined}
        aria-label={isMultiUniversity ? `ตะกร้าสินค้า ${uniEn}` : undefined}
      >
        {isMultiUniversity ? (
          <header className="cart-uni-head">
            <div className="cart-uni-head-copy">
              <h2 className="cart-uni-title">{uniEn}</h2>
              <p className="cart-uni-sub">
                {uCart.university.nameTh} · {uniQty} ตัว
              </p>
            </div>

            <div className="cart-uni-head-actions">
              <Link
                href={`/shop/${uCart.university.slug}`}
                className="btn btn-secondary btn-sm is-thai"
              >
                เลือกสินค้าเพิ่ม
              </Link>

              {!isConfirmingClear ? (
                <button
                  type="button"
                  className="btn btn-quiet btn-sm is-thai"
                  onClick={() => setConfirmClearUniId(uniId)}
                >
                  ล้างตะกร้า
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm is-thai"
                    onClick={() => {
                      clearUniversityCart(uniId);
                      setConfirmClearUniId(null);
                    }}
                  >
                    ยืนยันล้าง {uniEn}
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet btn-sm is-thai"
                    onClick={() => setConfirmClearUniId(null)}
                  >
                    ยกเลิก
                  </button>
                </>
              )}
            </div>
          </header>
        ) : null}

        {!quantityCapCheck.ok || limitFeedback ? (
          <div style={{ display: "grid", gap: "10px", marginBottom: "18px" }}>
            {!quantityCapCheck.ok ? (
              <p className="form-alert" role="alert">
                {quantityCapCheck.message}
              </p>
            ) : null}
            {limitFeedback ? (
              <p className="form-notice is-warn" role="status">
                {limitFeedback}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="checkout-layout">
          <div className="checkout-main">
            <div className="cart-list">
              {uCart.lines.map((line) => {
                const qty = line.instanceIds.length;
                const lineTotal = qty * line.unitPriceThb;
                const issue = lineIssues.get(line.lineId) ?? null;
                const live = activeLiveProducts?.[line.productId];
                const sizeChoices =
                  live && live.status !== "unavailable"
                    ? live.availableSizes
                    : line.availableSizes;
                const canEditLine = !issue || issue.kind === "invalid_size";
                const draftCount = line.instanceIds.filter((id) => {
                  const d = uCart.drafts[id];
                  return Boolean(
                    d && (d.printedName.trim() || d.printedNumber.trim())
                  );
                }).length;

                return (
                  <article
                    key={line.lineId}
                    className="cart-row"
                    data-issue={issue ? "true" : "false"}
                  >
                    <Link
                      href={`/products/${encodeURIComponent(line.productId)}`}
                      className="cart-row-media"
                      aria-label={`View ${line.productName}`}
                    >
                      <StoreImage
                        src={line.coverImageUrl}
                        alt={`${line.productName} — ${line.color}`}
                        sizes="96px"
                        fit="contain"
                      />
                    </Link>

                    <div className="cart-row-main">
                      <Link
                        href={`/products/${encodeURIComponent(line.productId)}`}
                        className="cart-row-name"
                      >
                        {formatEditorialTitle(line.productName)}
                      </Link>
                      <span className="cart-row-meta">
                        {line.collectionName} — {formatEditorialTitle(line.color)}
                        , Size {line.size}
                      </span>
                      <span className="cart-row-unit">
                        <span>{formatThb(line.unitPriceThb)} each</span>
                        {line.sizeSurchargeThb > 0 ? (
                          <span className="cart-row-fee">
                            {`(${formatThb(line.basePriceThb)} + ${formatThb(line.sizeSurchargeThb)} for ${line.size})`}
                          </span>
                        ) : null}
                        {draftCount > 0 ? (
                          <span className="cart-row-fee">
                            บันทึกข้อมูลสกรีนแล้ว {draftCount}/{qty} ตัว
                          </span>
                        ) : null}
                      </span>

                      {issue ? (
                        <p className="field-error" role="alert">
                          {issue.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="cart-row-foot">
                      <div className="cart-row-controls">
                        <label>
                          <span className="sr-only">
                            Change size for {line.productName}
                          </span>
                          <select
                            className="cart-size-select"
                            value={line.size}
                            disabled={!canEditLine}
                            onChange={(event) =>
                              handleSizeChange(uCart, line, event.target.value)
                            }
                          >
                            {!sizeChoices.includes(line.size) ? (
                              <option value={line.size} disabled>
                                {line.size} (Unavailable)
                              </option>
                            ) : null}
                            {sizeChoices.map((sz) => {
                              const fee = line.sizeSurcharges[sz] ?? 0;
                              return (
                                <option key={sz} value={sz}>
                                  {fee > 0 ? `${sz} (+${formatThb(fee)})` : sz}
                                </option>
                              );
                            })}
                          </select>
                        </label>

                        <div
                          className="qty"
                          role="group"
                          aria-label={`Quantity of ${line.productName} size ${line.size}`}
                        >
                          <button
                            type="button"
                            className="qty-btn"
                            aria-label="Decrease quantity"
                            disabled={!canEditLine || qty <= 1}
                            onClick={() => handleStepQuantity(uCart, line, -1)}
                          >
                            <Minus
                              size={14}
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                          </button>
                          <span className="qty-value">{qty}</span>
                          <button
                            type="button"
                            className="qty-btn"
                            aria-label="Increase quantity"
                            disabled={
                              !canEditLine ||
                              (rules.maxOrderQuantity !== null &&
                                uniQty >= rules.maxOrderQuantity)
                            }
                            onClick={() => handleStepQuantity(uCart, line, 1)}
                          >
                            <Plus
                              size={14}
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>

                      <span className="cart-row-total">
                        {formatThb(lineTotal)}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="icon-btn cart-row-remove"
                      aria-label={`Remove ${line.productName} size ${line.size}`}
                      onClick={() => {
                        clearUniFeedback(uniId);
                        removeLine(uniId, line.lineId);
                      }}
                    >
                      <X size={16} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </article>
                );
              })}
            </div>
          </div>

          <aside
            className="checkout-aside"
            aria-label={`Order summary for ${uniEn}`}
          >
            <section className="summary">
              <h2 className="summary-title">
                {isMultiUniversity ? `${uniEn} Summary` : "Order Summary"}
              </h2>
              <dl className="summary-list">
                <div className="summary-row">
                  <dt>Items ({uniQty})</dt>
                  <dd>{formatThb(uniSubtotal)}</dd>
                </div>
                {discountThb > 0 ? (
                  <div className="summary-row">
                    <dt>
                      Quantity discount ({rules.quantityDiscount.minQuantity}+
                      items)
                    </dt>
                    <dd>-{formatThb(discountThb)}</dd>
                  </div>
                ) : null}
                <div className="summary-row">
                  <dt>Estimated shipping</dt>
                  <dd>{formatThb(estimatedShippingThb)} (Pickup ฿0)</dd>
                </div>
                <div className="summary-row is-total">
                  <dt>Merchandise total</dt>
                  <dd>{formatThb(netMerchandiseThb)}</dd>
                </div>
              </dl>

              {remainingForDiscount > 0 ? (
                <p className="summary-note">
                  เพิ่มอีก {remainingForDiscount} ตัว เพื่อรับส่วนลด{" "}
                  {formatThb(rules.quantityDiscount.fixedDiscountThb)}
                </p>
              ) : null}
              <p className="summary-note">
                ขั้นตอนถัดไป: กรอกชื่อและหมายเลขสกรีนแยกตามจำนวนเสื้อทุกตัว
              </p>

              <div
                className={
                  isMultiUniversity ? "cart-uni-cta" : "cart-desktop-cta"
                }
              >
                {hasBlockingIssues ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-block is-thai"
                    disabled
                  >
                    กรุณาแก้ไขรายการที่มีปัญหาก่อน
                  </button>
                ) : (
                  <Link
                    href={checkoutHref}
                    className="btn btn-primary btn-block is-thai"
                    aria-disabled={validating ? "true" : undefined}
                  >
                    {validating
                      ? "กำลังตรวจสอบ..."
                      : isMultiUniversity
                        ? `ชำระเงิน ${uniEn}: สกรีนชื่อ & หมายเลข`
                        : "ถัดไป: สกรีนชื่อ & หมายเลข"}
                  </Link>
                )}
              </div>
            </section>
          </aside>
        </div>

        {!isMultiUniversity ? (
          <div className="action-bar cart-mobile-action-bar">
            <div className="action-bar-inner">
              <dl className="action-bar-total">
                <dt>{uniQty} jerseys</dt>
                <dd>{formatThb(netMerchandiseThb)}</dd>
              </dl>

              <div className="action-bar-row">
                {hasBlockingIssues ? (
                  <button
                    type="button"
                    className="btn btn-primary is-thai"
                    disabled
                  >
                    กรุณาแก้ไขรายการที่มีปัญหาก่อน
                  </button>
                ) : (
                  <Link
                    href={checkoutHref}
                    className="btn btn-primary is-thai"
                    aria-disabled={validating ? "true" : undefined}
                  >
                    {validating
                      ? "กำลังตรวจสอบ..."
                      : "ถัดไป: สกรีนชื่อ & หมายเลข"}
                  </Link>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </section>
    );
  }

  const singleCart = universityCarts.length === 1 ? universityCarts[0] : null;
  const singleUniId = singleCart?.university.id ?? "";
  const isConfirmingSingleClear =
    Boolean(singleUniId) && confirmClearUniId === singleUniId;

  return (
    <>
      <div className="section-head">
        <div className="section-head-text">
          <h1 className="sf-heading">Shopping Bag</h1>
          {singleCart ? (
            <p className="sf-lede">
              {formatEditorialTitle(singleCart.university.nameEn)} —{" "}
              {singleCart.university.nameTh} ({totalQuantity} ตัว)
            </p>
          ) : (
            <p className="sf-lede">
              {universityCarts.length} มหาวิทยาลัย · รวม {totalQuantity} ตัว ·
              ชำระเงินแยกทีละมหาวิทยาลัย
            </p>
          )}
        </div>

        <div className="section-head-actions">
          {singleCart ? (
            <>
              <Link
                href={`/shop/${singleCart.university.slug}`}
                className="btn btn-secondary btn-sm is-thai"
              >
                เลือกสินค้าเพิ่ม
              </Link>

              {!isConfirmingSingleClear ? (
                <button
                  type="button"
                  className="btn btn-quiet btn-sm is-thai"
                  onClick={() => setConfirmClearUniId(singleUniId)}
                >
                  ล้างตะกร้า
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm is-thai"
                    onClick={() => {
                      clearUniversityCart(singleUniId);
                      setConfirmClearUniId(null);
                    }}
                  >
                    ยืนยันล้างตะกร้า
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet btn-sm is-thai"
                    onClick={() => setConfirmClearUniId(null)}
                  >
                    ยกเลิก
                  </button>
                </>
              )}
            </>
          ) : (
            <Link href="/" className="btn btn-secondary btn-sm is-thai">
              เลือกสินค้าเพิ่ม
            </Link>
          )}
        </div>
      </div>

      {priceNotice || activeValidationError ? (
        <div style={{ display: "grid", gap: "12px", marginBottom: "24px" }}>
          {priceNotice ? (
            <p className="form-notice" role="status">
              อัปเดตราคาสินค้าและค่าไซส์พิเศษในตะกร้าให้ตรงกับข้อมูลล่าสุดเรียบร้อยแล้ว
            </p>
          ) : null}

          {activeValidationError ? (
            <div className="form-alert" role="alert">
              <span>{activeValidationError}</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {isMultiUniversity ? (
        <div className="cart-uni-stack">
          {universityCarts.map((uCart) => renderUniversitySection(uCart))}
        </div>
      ) : singleCart ? (
        renderUniversitySection(singleCart)
      ) : null}
    </>
  );
}
