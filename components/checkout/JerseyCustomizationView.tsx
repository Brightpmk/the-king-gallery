"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useCart } from "@/components/CartProvider";
import {
  checkOrderQuantityBounds,
  expandCartToJerseyInstances,
  type ExpandedJerseyInstance
} from "@/lib/domain/cart";
import {
  MAX_PRINTED_NAME_LENGTH,
  MAX_PRINTED_NUMBER_LENGTH,
  validatePrintedName,
  validatePrintedNumber
} from "@/lib/domain/customization";
import { calculateQuantityDiscountThb } from "@/lib/domain/pricing";
import { formatThb } from "@/lib/format";
import type {
  StoreCartProductStatus,
  StoreCartValidationResponse,
  StoreOrderRules
} from "@/lib/storefront/types";

type JerseyCustomizationViewProps = {
  initialRules: StoreOrderRules;
};

type FieldTouchState = Record<string, { name?: boolean; number?: boolean }>;

export function JerseyCustomizationView({
  initialRules
}: JerseyCustomizationViewProps) {
  const {
    hydrated,
    cart,
    totalQuantity,
    merchandiseSubtotalThb,
    updateDraft,
    syncCatalogSnapshots
  } = useCart();

  const [rules, setRules] = useState<StoreOrderRules>(initialRules);
  const [liveProducts, setLiveProducts] = useState<Record<
    string,
    StoreCartProductStatus
  > | null>(null);
  const [validationError, setValidationError] = useState("");
  const [touched, setTouched] = useState<FieldTouchState>({});
  const [submittedAttempt, setSubmittedAttempt] = useState(false);
  const [verifiedReady, setVerifiedReady] = useState(false);

  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const instances = useMemo(() => expandCartToJerseyInstances(cart), [cart]);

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

    async function reconcileCatalog() {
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
              "ไม่สามารถตรวจสอบความพร้อมของสินค้าล่าสุดได้ กรุณากลับไปตรวจสอบที่หน้าตะกร้า"
          );
          return;
        }

        setValidationError("");
        setRules(payload.rules);
        setLiveProducts(payload.products);
        syncCatalogSnapshots(payload.products);
      } catch {
        if (!cancelled) {
          setValidationError(
            "ไม่สามารถเชื่อมต่อเพื่อตรวจสอบความพร้อมของสินค้าได้ กรุณาลองใหม่อีกครั้ง"
          );
        }
      }
    }

    void reconcileCatalog();
    return () => {
      cancelled = true;
    };
  }, [hydrated, productIdsKey, syncCatalogSnapshots]);

  const activeLiveProducts = productIdsKey ? liveProducts : null;
  const activeValidationError = productIdsKey ? validationError : "";

  const hasCatalogBlocker = useMemo(() => {
    if (!activeLiveProducts) return false;
    return cart.lines.some((line) => {
      const live = activeLiveProducts[line.productId];
      if (!live || live.status !== "available") return true;
      if (cart.university && live.university.id !== cart.university.id) {
        return true;
      }
      return !live.availableSizes.includes(line.size);
    });
  }, [cart.lines, cart.university, activeLiveProducts]);

  const capCheck = checkOrderQuantityBounds({
    nextTotalQuantity: totalQuantity,
    maxOrderQuantity: rules.maxOrderQuantity,
    serverMaxJerseys: rules.serverMaxJerseys
  });

  const validations = useMemo(() => {
    const map = new Map<
      string,
      {
        name: ReturnType<typeof validatePrintedName>;
        number: ReturnType<typeof validatePrintedNumber>;
        valid: boolean;
      }
    >();

    for (const item of instances) {
      const name = validatePrintedName(item.printedName);
      const number = validatePrintedNumber(item.printedNumber);
      map.set(item.instanceId, {
        name,
        number,
        valid: name.ok && number.ok
      });
    }
    return map;
  }, [instances]);

  const completedCount = useMemo(() => {
    let count = 0;
    for (const v of validations.values()) {
      if (v.valid) count += 1;
    }
    return count;
  }, [validations]);

  const allDraftsValid =
    instances.length > 0 && completedCount === instances.length;

  const discountThb = calculateQuantityDiscountThb(
    totalQuantity,
    merchandiseSubtotalThb,
    rules.quantityDiscount
  );
  const netMerchandiseThb = merchandiseSubtotalThb - discountThb;

  function markTouched(instanceId: string, field: "name" | "number") {
    setTouched((prev) => ({
      ...prev,
      [instanceId]: {
        ...prev[instanceId],
        [field]: true
      }
    }));
  }

  function handleValidateAll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittedAttempt(true);

    if (hasCatalogBlocker || !capCheck.ok || Boolean(activeValidationError)) {
      setVerifiedReady(false);
      return;
    }

    for (const item of instances) {
      const check = validations.get(item.instanceId);
      if (!check) continue;
      if (!check.name.ok) {
        setVerifiedReady(false);
        inputRefs.current[`${item.instanceId}:name`]?.focus();
        return;
      }
      if (!check.number.ok) {
        setVerifiedReady(false);
        inputRefs.current[`${item.instanceId}:number`]?.focus();
        return;
      }
    }

    setVerifiedReady(true);
  }

  if (!hydrated) {
    return (
      <div className="checkout-main" aria-busy="true">
        {[0, 1].map((key) => (
          <div
            key={key}
            className="skeleton-block"
            style={{ height: "160px", width: "100%" }}
          />
        ))}
      </div>
    );
  }

  if (instances.length === 0 || !cart.university) {
    return (
      <div className="state">
        <span className="state-mark" aria-hidden="true">
          ◇
        </span>
        <h2>ยังไม่มีรายการเสื้อสำหรับระบุข้อมูลสกรีน</h2>
        <p>กรุณาเลือกเสื้อและไซส์ลงในตะกร้าก่อนเข้าสู่ขั้นตอนกรอกชื่อและหมายเลขสกรีน</p>
        <Link href="/" className="btn btn-primary btn-sm is-thai">
          เลือกมหาวิทยาลัย
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleValidateAll} noValidate>
      <div className="section-head">
        <div className="section-head-text">
          <p className="eyebrow">{cart.university.nameEn}</p>
          <h1 className="display-lg">
            Jersey <span className="serif-accent">personalization</span>
          </h1>
          <p className="body-sm flush-bottom">
            กรอกชื่อและหมายเลขสกรีนสำหรับเสื้อทั้ง {instances.length} ตัว
            (ข้อมูลจะถูกบันทึกอัตโนมัติ)
          </p>
        </div>

        <div className="section-head-actions">
          <Link href="/cart" className="btn btn-secondary btn-sm is-thai">
            ← แก้ไขตะกร้า
          </Link>
        </div>
      </div>

      <div className="checkout-layout">
        <div className="checkout-main">
          <p className="form-notice" role="note">
            ชื่อสกรีนใช้ตัวอักษรภาษาอังกฤษ (A–Z) และตัวเลข (0–9) เท่านั้น
            เว้นวรรคระหว่างคำได้ สูงสุด {MAX_PRINTED_NAME_LENGTH} ตัวอักษร ·
            หมายเลขสกรีนเก็บเป็นข้อความตรงตามที่พิมพ์ (คงเลข 0 ด้านหน้าได้ เช่น{" "}
            00, 07, 99+)
          </p>

          {hasCatalogBlocker || !capCheck.ok || activeValidationError ? (
            <div className="form-alert" role="alert">
              <div style={{ display: "grid", gap: "8px" }}>
                <span>
                  {activeValidationError ||
                    (!capCheck.ok
                      ? capCheck.message
                      : "มีสินค้าในตะกร้าที่ปิดรับพรีออเดอร์หรือไม่พร้อมจำหน่าย กรุณากลับไปแก้ไขที่หน้าตะกร้า")}
                </span>
                <Link
                  href="/cart"
                  className="btn btn-secondary btn-sm is-thai"
                  style={{ width: "fit-content" }}
                >
                  กลับไปหน้าตะกร้า
                </Link>
              </div>
            </div>
          ) : null}

          {instances.map((item: ExpandedJerseyInstance) => {
            const check = validations.get(item.instanceId);
            const showNameError =
              (submittedAttempt || touched[item.instanceId]?.name) &&
              check &&
              !check.name.ok;
            const showNumberError =
              (submittedAttempt || touched[item.instanceId]?.number) &&
              check &&
              !check.number.ok;

            const trimmedNameLen = item.printedName.trim().length;
            const nameInputId = `jersey-name-${item.instanceId}`;
            const numberInputId = `jersey-number-${item.instanceId}`;

            return (
              <section
                key={item.instanceId}
                className="form-block"
                aria-label={`ข้อมูลสกรีนเสื้อตัวที่ ${item.sequenceNumber}`}
              >
                <div className="form-block-head">
                  <div>
                    <p className="form-block-title">
                      Jersey {item.sequenceNumber} of {instances.length}
                      {item.lineQuantity > 1
                        ? ` · #${item.lineSequenceNumber}/${item.lineQuantity}`
                        : ""}
                    </p>
                    <p
                      className="cart-row-name"
                      style={{ margin: "4px 0 2px" }}
                    >
                      {item.productName}
                    </p>
                    <p className="cart-row-meta flush-bottom">
                      {item.collectionName} · {item.color} · Size{" "}
                      <strong>{item.size}</strong>
                    </p>
                  </div>

                  <span className="cart-row-total">
                    {formatThb(item.unitPriceThb)}
                  </span>
                </div>

                <div className="field-grid">
                  <div className="field">
                    <div className="field-label-row">
                      <label htmlFor={nameInputId} className="field-label">
                        ชื่อสกรีน (บังคับ)
                      </label>
                      <span className="field-hint">
                        {trimmedNameLen}/{MAX_PRINTED_NAME_LENGTH}
                      </span>
                    </div>

                    <input
                      ref={(el) => {
                        inputRefs.current[`${item.instanceId}:name`] = el;
                      }}
                      id={nameInputId}
                      type="text"
                      required
                      maxLength={MAX_PRINTED_NAME_LENGTH + 4}
                      autoComplete="off"
                      spellCheck={false}
                      className="field-input"
                      placeholder="เช่น SOMCHAI หรือ KING 09"
                      aria-invalid={showNameError ? "true" : "false"}
                      aria-describedby={
                        showNameError ? `${nameInputId}-err` : undefined
                      }
                      value={item.printedName}
                      onChange={(event) => {
                        setVerifiedReady(false);
                        updateDraft(item.instanceId, {
                          printedName: event.target.value
                        });
                      }}
                      onBlur={() => markTouched(item.instanceId, "name")}
                    />

                    {showNameError && check && !check.name.ok ? (
                      <p
                        id={`${nameInputId}-err`}
                        className="field-error"
                        role="alert"
                      >
                        {check.name.message}
                      </p>
                    ) : (
                      <span className="field-hint">
                        A–Z, 0–9 และเว้นวรรค สูงสุด {MAX_PRINTED_NAME_LENGTH}{" "}
                        ตัวอักษร
                      </span>
                    )}
                  </div>

                  <div className="field">
                    <div className="field-label-row">
                      <label htmlFor={numberInputId} className="field-label">
                        หมายเลขสกรีน (บังคับ)
                      </label>
                      <span className="field-hint">คงเลข 0 ด้านหน้าได้</span>
                    </div>

                    <input
                      ref={(el) => {
                        inputRefs.current[`${item.instanceId}:number`] = el;
                      }}
                      id={numberInputId}
                      type="text"
                      inputMode="text"
                      required
                      maxLength={MAX_PRINTED_NUMBER_LENGTH}
                      autoComplete="off"
                      spellCheck={false}
                      className="field-input"
                      placeholder="เช่น 07, 00, 99+"
                      aria-invalid={showNumberError ? "true" : "false"}
                      aria-describedby={
                        showNumberError ? `${numberInputId}-err` : undefined
                      }
                      value={item.printedNumber}
                      onChange={(event) => {
                        setVerifiedReady(false);
                        updateDraft(item.instanceId, {
                          printedNumber: event.target.value
                        });
                      }}
                      onBlur={() => markTouched(item.instanceId, "number")}
                    />

                    {showNumberError && check && !check.number.ok ? (
                      <p
                        id={`${numberInputId}-err`}
                        className="field-error"
                        role="alert"
                      >
                        {check.number.message}
                      </p>
                    ) : (
                      <span className="field-hint">
                        เก็บเป็นข้อความตรงตามที่พิมพ์
                      </span>
                    )}
                  </div>
                </div>
              </section>
            );
          })}

          {verifiedReady && allDraftsValid && !hasCatalogBlocker && capCheck.ok ? (
            <section
              className="form-notice is-ok"
              role="status"
              aria-label="สรุปข้อมูลสกรีนที่พร้อมดำเนินการต่อ"
            >
              <div style={{ display: "grid", gap: "10px", flex: 1 }}>
                <p className="th-label flush-bottom">
                  บันทึกข้อมูลสกรีนครบทั้ง {instances.length} ตัวเรียบร้อยแล้ว
                </p>
                <p className="th-helper flush-bottom">
                  ขั้นตอนข้อมูลลูกค้า การจัดส่ง และชำระเงินจะเปิดใช้งานใน Phase 5
                  โดยรายการตะกร้าและข้อความสกรีนทั้งหมดจะถูกบันทึกไว้บนอุปกรณ์นี้
                </p>

                <dl className="summary-list">
                  {instances.map((item) => {
                    const nameRes = validatePrintedName(item.printedName);
                    const numRes = validatePrintedNumber(item.printedNumber);
                    return (
                      <div key={`rev-${item.instanceId}`} className="summary-row">
                        <dt>
                          #{item.sequenceNumber} {item.collectionName} ·{" "}
                          {item.productName} ({item.color}) · {item.size}
                        </dt>
                        <dd>
                          {nameRes.ok ? nameRes.value : item.printedName} /{" "}
                          {numRes.ok ? numRes.value : item.printedNumber}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            </section>
          ) : null}
        </div>

        <aside className="checkout-aside" aria-label="Order summary">
          <div className="summary">
            <h2 className="summary-title">Progress &amp; Summary</h2>
            <dl className="summary-list">
              <div className="summary-row">
                <dt>Completed</dt>
                <dd>
                  {completedCount} / {instances.length}
                </dd>
              </div>
              <div className="summary-row">
                <dt>Items ({totalQuantity})</dt>
                <dd>{formatThb(merchandiseSubtotalThb)}</dd>
              </div>
              {discountThb > 0 ? (
                <div className="summary-row">
                  <dt>Discount</dt>
                  <dd>-{formatThb(discountThb)}</dd>
                </div>
              ) : null}
              <div className="summary-row is-total">
                <dt>Merchandise total</dt>
                <dd>{formatThb(netMerchandiseThb)}</dd>
              </div>
            </dl>
            <p className="summary-note">
              การแก้ไขตะกร้าจะไม่สลับชื่อหรือหมายเลขที่กรอกไว้ไปยังเสื้อตัวอื่น
            </p>
          </div>
        </aside>
      </div>

      <div className="action-bar">
        <div className="action-bar-inner">
          <dl className="action-bar-total">
            <dt>
              {completedCount} / {instances.length} completed
            </dt>
            <dd>{formatThb(netMerchandiseThb)}</dd>
          </dl>

          <div className="action-bar-row">
            <Link href="/cart" className="btn btn-secondary is-thai">
              ย้อนกลับ
            </Link>
            <button
              type="submit"
              className="btn btn-primary is-thai"
              disabled={
                hasCatalogBlocker ||
                !capCheck.ok ||
                Boolean(activeValidationError)
              }
            >
              {allDraftsValid
                ? "ยืนยันข้อมูลสกรีน"
                : `ตรวจสอบข้อมูล (${completedCount}/${instances.length})`}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
