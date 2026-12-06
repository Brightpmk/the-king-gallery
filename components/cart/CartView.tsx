"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Info,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2
} from "lucide-react";
import { useCart } from "@/components/CartProvider";
import { StoreImage } from "@/components/StoreImage";
import {
  checkOrderQuantityBounds,
  type CartLine
} from "@/lib/domain/cart";
import {
  calculateQuantityDiscountThb,
  calculateShippingFeeThb
} from "@/lib/domain/pricing";
import { isJerseySize, type JerseySize } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";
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
    cart,
    totalQuantity,
    merchandiseSubtotalThb,
    updateQuantity,
    updateSize,
    removeLine,
    syncCatalogSnapshots,
    clearCart
  } = useCart();

  const [rules, setRules] = useState<StoreOrderRules>(initialRules);
  const [liveProducts, setLiveProducts] = useState<Record<
    string,
    StoreCartProductStatus
  > | null>(null);
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [priceNotice, setPriceNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [limitFeedback, setLimitFeedback] = useState("");

  const productIdsKey = useMemo(() => {
    const unique = Array.from(new Set(cart.lines.map((line) => line.productId)));
    unique.sort();
    return unique.join(",");
  }, [cart.lines]);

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

        // Detect whether any unit price changed before syncing snapshots
        const anyPriceChanged = cart.lines.some((line) => {
          const live = payload.products?.[line.productId];
          if (!live || live.status === "unavailable") return false;
          const nextSurcharge = live.sizeSurcharges[line.size] ?? 0;
          return live.basePriceThb + nextSurcharge !== line.unitPriceThb;
        });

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

  function getLineIssue(line: CartLine): LineIssue | null {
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
    if (cart.university && live.university.id !== cart.university.id) {
      return {
        kind: "wrong_university",
        message: "สินค้านี้ไม่ได้อยู่ในมหาวิทยาลัยเดียวกับตะกร้าปัจจุบัน กรุณาลบออก"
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

  const lineIssues = useMemo(() => {
    const map = new Map<string, LineIssue>();
    for (const line of cart.lines) {
      const issue = getLineIssue(line);
      if (issue) {
        map.set(line.lineId, issue);
      }
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.lines, cart.university, activeLiveProducts]);

  const quantityCapCheck = checkOrderQuantityBounds({
    nextTotalQuantity: totalQuantity,
    maxOrderQuantity: rules.maxOrderQuantity,
    serverMaxJerseys: rules.serverMaxJerseys
  });

  const discountThb = calculateQuantityDiscountThb(
    totalQuantity,
    merchandiseSubtotalThb,
    rules.quantityDiscount
  );
  const netMerchandiseThb = merchandiseSubtotalThb - discountThb;
  const estimatedShippingThb = calculateShippingFeeThb(
    totalQuantity,
    "shipping",
    rules.shippingRates
  );

  const hasBlockingIssues =
    lineIssues.size > 0 || !quantityCapCheck.ok || Boolean(activeValidationError);

  const collectionsInCart = useMemo(() => {
    const names = new Set(cart.lines.map((l) => l.collectionName));
    return Array.from(names);
  }, [cart.lines]);

  function handleStepQuantity(line: CartLine, delta: number) {
    setLimitFeedback("");
    const currentLineQty = line.instanceIds.length;
    const nextLineQty = currentLineQty + delta;

    if (delta > 0) {
      const check = checkOrderQuantityBounds({
        nextTotalQuantity: totalQuantity + delta,
        maxOrderQuantity: rules.maxOrderQuantity,
        serverMaxJerseys: rules.serverMaxJerseys
      });
      if (!check.ok) {
        setLimitFeedback(check.message);
        return;
      }
    }

    updateQuantity(line.lineId, nextLineQty);
  }

  function handleSizeChange(line: CartLine, nextSizeRaw: string) {
    setLimitFeedback("");
    if (!isJerseySize(nextSizeRaw)) return;
    updateSize(line.lineId, nextSizeRaw as JerseySize);
  }

  if (!hydrated) {
    return (
      <div className="cart-layout" aria-busy="true">
        <div className="cart-lines-stack">
          {[0, 1].map((key) => (
            <div
              key={key}
              className="skeleton-block"
              style={{ height: "136px", width: "100%" }}
            />
          ))}
        </div>
        <div className="skeleton-block" style={{ height: "280px", width: "100%" }} />
      </div>
    );
  }

  if (cart.lines.length === 0 || !cart.university) {
    return (
      <div className="store-empty-box">
        <ShoppingBag size={30} strokeWidth={1.5} aria-hidden="true" />
        <p className="eyebrow">Empty Bag</p>
        <h2 className="display-md">ตะกร้าสินค้าของคุณยังว่างอยู่</h2>
        <p className="th-body flush-bottom" style={{ maxWidth: "46ch" }}>
          เลือกมหาวิทยาลัยและคอลเลกชันเพื่อเพิ่มเสื้อเจอร์ซีย์ลงตะกร้า
          สามารถคละหลายคอลเลกชันภายในมหาวิทยาลัยเดียวกันได้
        </p>
        <Link href="/" className="btn-primary th-cta">
          <span>เลือกชมมหาวิทยาลัยและคอลเลกชัน</span>
          <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
    );
  }

  const remainingForDiscount =
    rules.quantityDiscount.enabled &&
    rules.quantityDiscount.fixedDiscountThb > 0 &&
    totalQuantity < rules.quantityDiscount.minQuantity
      ? rules.quantityDiscount.minQuantity - totalQuantity
      : 0;

  return (
    <div className="cart-layout">
      {/* Left column: Cart items */}
      <div className="cart-lines-stack">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px"
          }}
        >
          <div>
            <p className="eyebrow">Active Campus</p>
            <h2 className="display-md">
              {cart.university.nameEn} — {cart.university.nameTh}
            </h2>
            {collectionsInCart.length > 1 ? (
              <p className="caption flush-bottom">
                รวม {collectionsInCart.length} คอลเลกชันในคำสั่งซื้อเดียวกัน:{" "}
                {collectionsInCart.join(", ")}
              </p>
            ) : null}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <Link
              href={`/shop/${cart.university.slug}`}
              className="btn-secondary"
              style={{ minHeight: "38px", padding: "0 14px", fontSize: "0.8125rem" }}
            >
              เลือกสินค้าเพิ่ม
            </Link>

            {!confirmClear ? (
              <button
                type="button"
                className="btn-ghost-inline"
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>ล้างตะกร้า</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ minHeight: "38px", padding: "0 14px", fontSize: "0.8125rem" }}
                  onClick={() => {
                    clearCart();
                    setConfirmClear(false);
                  }}
                >
                  ยืนยันล้างตะกร้า
                </button>
                <button
                  type="button"
                  className="btn-ghost-inline"
                  onClick={() => setConfirmClear(false)}
                >
                  ยกเลิก
                </button>
              </>
            )}
          </div>
        </div>

        {priceNotice ? (
          <div className="store-notice" role="status">
            <Info
              size={17}
              strokeWidth={1.75}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: "2px" }}
            />
            <span className="th-helper flush-bottom">
              อัปเดตราคาสินค้าและค่าไซส์พิเศษในตะกร้าให้ตรงกับข้อมูลล่าสุดของร้านเรียบร้อยแล้ว
            </span>
          </div>
        ) : null}

        {activeValidationError ? (
          <div className="store-notice store-notice-bad" role="alert">
            <AlertTriangle
              size={17}
              strokeWidth={1.75}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: "2px" }}
            />
            <div style={{ display: "grid", gap: "8px", flex: 1 }}>
              <span className="th-helper flush-bottom">{activeValidationError}</span>
              <button
                type="button"
                className="btn-secondary"
                style={{ width: "fit-content", minHeight: "36px", padding: "0 12px", fontSize: "0.8125rem" }}
                onClick={() => window.location.reload()}
              >
                <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>ตรวจสอบอีกครั้ง</span>
              </button>
            </div>
          </div>
        ) : null}

        {!quantityCapCheck.ok ? (
          <div className="store-notice store-notice-bad" role="alert">
            <AlertTriangle
              size={17}
              strokeWidth={1.75}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: "2px" }}
            />
            <span className="th-helper flush-bottom">
              {quantityCapCheck.message}
            </span>
          </div>
        ) : null}

        {limitFeedback ? (
          <div className="store-notice store-notice-warn" role="status">
            <Info
              size={17}
              strokeWidth={1.75}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: "2px" }}
            />
            <span className="th-helper flush-bottom">{limitFeedback}</span>
          </div>
        ) : null}

        {cart.lines.map((line) => {
          const qty = line.instanceIds.length;
          const lineTotal = qty * line.unitPriceThb;
          const issue = lineIssues.get(line.lineId) ?? null;
          const live = activeLiveProducts?.[line.productId];
          const sizeChoices =
            live && live.status !== "unavailable"
              ? live.availableSizes
              : line.availableSizes;
          const canEditLine =
            !issue || issue.kind === "invalid_size";
          const draftCount = line.instanceIds.filter((id) => {
            const d = cart.drafts[id];
            return Boolean(d && (d.printedName.trim() || d.printedNumber.trim()));
          }).length;

          return (
            <article
              key={line.lineId}
              className="cart-line-card"
              data-issue={issue ? "true" : "false"}
            >
              <Link
                href={`/products/${encodeURIComponent(line.productId)}`}
                className="cart-line-thumb"
                aria-label={`ดูรายละเอียด ${line.productName}`}
              >
                <StoreImage
                  src={line.coverImageUrl}
                  alt={`${line.productName} (${line.color})`}
                  sizes="84px"
                  fit="cover"
                />
              </Link>

              <div className="cart-line-body">
                <div className="cart-line-head">
                  <div style={{ display: "grid", gap: "4px" }}>
                    <span className="eyebrow">{line.collectionName}</span>
                    <Link
                      href={`/products/${encodeURIComponent(line.productId)}`}
                      className="th-label"
                    >
                      {line.productName}
                    </Link>
                    <span className="caption">
                      สี {line.color} · {formatThb(line.unitPriceThb)} / ตัว
                      {line.sizeSurchargeThb > 0
                        ? ` (รวมค่าไซส์ +${formatThb(line.sizeSurchargeThb)})`
                        : ""}
                    </span>
                    {draftCount > 0 ? (
                      <span className="caption">
                        บันทึกข้อมูลสกรีนแล้ว {draftCount} / {qty} ตัว
                      </span>
                    ) : null}
                  </div>

                  <strong
                    style={{
                      fontSize: "1rem",
                      fontVariantNumeric: "tabular-nums",
                      whiteSpace: "nowrap"
                    }}
                  >
                    {formatThb(lineTotal)}
                  </strong>
                </div>

                {issue ? (
                  <div className="store-notice store-notice-bad" role="alert">
                    <AlertTriangle
                      size={16}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      style={{ flexShrink: 0, marginTop: "2px" }}
                    />
                    <span className="th-helper flush-bottom">
                      {issue.message}
                    </span>
                  </div>
                ) : null}

                <div className="cart-line-controls">
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
                    <label>
                      <span className="sr-only">
                        เปลี่ยนไซส์สำหรับ {line.productName}
                      </span>
                      <select
                        className="store-select"
                        value={line.size}
                        disabled={!canEditLine}
                        onChange={(event) =>
                          handleSizeChange(line, event.target.value)
                        }
                      >
                        {!sizeChoices.includes(line.size) ? (
                          <option value={line.size} disabled>
                            ไซส์ {line.size} (ไม่เปิดจำหน่าย)
                          </option>
                        ) : null}
                        {sizeChoices.map((sz) => {
                          const fee = line.sizeSurcharges[sz] ?? 0;
                          return (
                            <option key={sz} value={sz}>
                              {fee > 0
                                ? `ไซส์ ${sz} (+${formatThb(fee)})`
                                : `ไซส์ ${sz}`}
                            </option>
                          );
                        })}
                      </select>
                    </label>

                    <div
                      className="qty-stepper"
                      role="group"
                      aria-label={`จำนวน ${line.productName} ไซส์ ${line.size}`}
                    >
                      <button
                        type="button"
                        className="qty-stepper-btn"
                        aria-label="ลดจำนวน"
                        disabled={!canEditLine || qty <= 1}
                        onClick={() => handleStepQuantity(line, -1)}
                      >
                        <Minus size={15} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                      <span className="qty-stepper-value">{qty}</span>
                      <button
                        type="button"
                        className="qty-stepper-btn"
                        aria-label="เพิ่มจำนวน"
                        disabled={
                          !canEditLine ||
                          (rules.maxOrderQuantity !== null &&
                            totalQuantity >= rules.maxOrderQuantity)
                        }
                        onClick={() => handleStepQuantity(line, 1)}
                      >
                        <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn-ghost-inline"
                    aria-label={`ลบ ${line.productName} ไซส์ ${line.size} ออกจากตะกร้า`}
                    onClick={() => {
                      setLimitFeedback("");
                      removeLine(line.lineId);
                    }}
                  >
                    <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>ลบออก</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Right column: Order Summary */}
      <aside className="summary-card summary-card-sticky" aria-label="สรุปราคาเบื้องต้น">
        <div>
          <p className="eyebrow">Order Summary</p>
          <h2 className="display-md">สรุปรายการในตะกร้า</h2>
        </div>

        <div className="summary-rows">
          <div className="summary-row">
            <span>จำนวนเสื้อทั้งหมด</span>
            <strong>{totalQuantity} ตัว</strong>
          </div>
          <div className="summary-row">
            <span>ค่าสินค้า (รวมค่าไซส์และสกรีน)</span>
            <span>{formatThb(merchandiseSubtotalThb)}</span>
          </div>

          {discountThb > 0 ? (
            <div className="summary-row">
              <span>
                ส่วนลดตามจำนวน (ครบ {rules.quantityDiscount.minQuantity} ตัว)
              </span>
              <strong>-{formatThb(discountThb)}</strong>
            </div>
          ) : null}

          <div className="summary-row">
            <span className="caption">ค่าจัดส่งโดยประมาณ</span>
            <span className="caption">
              {formatThb(estimatedShippingThb)} (รับเองฟรี)
            </span>
          </div>
        </div>

        <div className="summary-total-row">
          <span>ยอดสินค้าสุทธิ</span>
          <span>{formatThb(netMerchandiseThb)}</span>
        </div>

        {remainingForDiscount > 0 ? (
          <p className="caption flush-bottom">
            เพิ่มอีก {remainingForDiscount} ตัว เพื่อรับส่วนลด{" "}
            {formatThb(rules.quantityDiscount.fixedDiscountThb)} ต่อคำสั่งซื้อ
          </p>
        ) : null}

        {hasBlockingIssues ? (
          <>
            <button
              type="button"
              className="btn-primary btn-full th-cta"
              disabled
            >
              กรุณาแก้ไขรายการที่มีปัญหาก่อนดำเนินการต่อ
            </button>
            <p className="caption flush-bottom">
              โปรดลบสินค้าที่ปิดรับพรีออเดอร์/ไม่เปิดจำหน่าย หรือปรับไซส์และจำนวนให้อยู่ในเงื่อนไข
            </p>
          </>
        ) : (
          <Link
            href="/checkout/customize"
            className="btn-primary btn-full th-cta"
            aria-disabled={validating ? "true" : undefined}
          >
            <span>
              {validating
                ? "กำลังตรวจสอบสถานะล่าสุด..."
                : `ถัดไป: สกรีนชื่อ & หมายเลข (${totalQuantity} ตัว)`}
            </span>
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        )}

        <p className="caption flush-bottom">
          ระบบจะสร้างแบบฟอร์มระบุชื่อและหมายเลขสกรีนแยกตามจำนวนเสื้อทุกตัวในขั้นตอนถัดไป
          ข้อมูลที่ร่างไว้จะถูกบันทึกอัตโนมัติบนอุปกรณ์นี้
        </p>
      </aside>
    </div>
  );
}
