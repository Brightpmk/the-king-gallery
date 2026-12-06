"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Info,
  ShoppingBag
} from "lucide-react";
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
import { formatIndex, formatThb } from "@/lib/format";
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
      <div className="cart-layout" aria-busy="true">
        <div className="jersey-forms-stack">
          {[0, 1].map((key) => (
            <div
              key={key}
              className="skeleton-block"
              style={{ height: "176px", width: "100%" }}
            />
          ))}
        </div>
        <div className="skeleton-block" style={{ height: "260px", width: "100%" }} />
      </div>
    );
  }

  if (instances.length === 0 || !cart.university) {
    return (
      <div className="store-empty-box">
        <ShoppingBag size={30} strokeWidth={1.5} aria-hidden="true" />
        <p className="eyebrow">No Jerseys in Bag</p>
        <h2 className="display-md">ยังไม่มีรายการเสื้อสำหรับระบุข้อมูลสกรีน</h2>
        <p className="th-body flush-bottom" style={{ maxWidth: "46ch" }}>
          กรุณาเลือกเสื้อและไซส์ลงในตะกร้าก่อนเข้าสู่ขั้นตอนกรอกชื่อและหมายเลขสกรีน
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "center" }}>
          <Link href="/" className="btn-primary th-cta">
            ไปเลือกชมสินค้า
          </Link>
          <Link href="/cart" className="btn-secondary th-cta">
            ดูตะกร้าสินค้า
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form className="cart-layout" onSubmit={handleValidateAll} noValidate>
      {/* Left column: One form card per physical jersey (no repeated images) */}
      <div className="jersey-forms-stack">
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
            <p className="eyebrow">
              {cart.university.nameEn} — {instances.length} ตัว
            </p>
            <h2 className="display-md">ระบุชื่อและหมายเลขสกรีนทีละตัว</h2>
          </div>

          <Link href="/cart" className="btn-secondary th-cta">
            <ArrowLeft size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>กลับไปแก้ไขตะกร้า</span>
          </Link>
        </div>

        <div className="store-notice" role="note">
          <Info
            size={17}
            strokeWidth={1.75}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: "2px" }}
          />
          <p className="th-helper flush-bottom">
            <strong>กติกาการสกรีน:</strong> ชื่อสกรีนใช้ตัวอักษรภาษาอังกฤษ (A–Z)
            และตัวเลข (0–9) เท่านั้น เว้นวรรคระหว่างคำได้ สูงสุด{" "}
            {MAX_PRINTED_NAME_LENGTH} ตัวอักษร (คงตัวพิมพ์ใหญ่-เล็กตามที่พิมพ์)
            ส่วนหมายเลขสกรีนกรอกได้ตามต้องการและคงเลข 0 ด้านหน้า (เช่น{" "}
            <code>00</code>, <code>07</code>, <code>99+</code>)
            ข้อมูลจะถูกบันทึกอัตโนมัติทุกตัวแม้ย้อนกลับไปแก้ไขตะกร้า
          </p>
        </div>

        {hasCatalogBlocker || !capCheck.ok || activeValidationError ? (
          <div className="store-notice store-notice-bad" role="alert">
            <AlertTriangle
              size={18}
              strokeWidth={1.75}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: "2px" }}
            />
            <div style={{ display: "grid", gap: "8px" }}>
              <p className="th-label flush-bottom">
                พบรายการในตะกร้าที่ต้องแก้ไขก่อนดำเนินการต่อ
              </p>
              <p className="th-helper flush-bottom">
                {activeValidationError ||
                  (!capCheck.ok
                    ? capCheck.message
                    : "มีสินค้าในตะกร้าที่ปิดรับพรีออเดอร์ เปลี่ยนสถานะ หรือไซส์ไม่พร้อมจำหน่าย กรุณากลับไปปรับรายการที่หน้าตะกร้า")}
              </p>
              <Link
                href="/cart"
                className="btn-secondary"
                style={{ width: "fit-content", minHeight: "36px", padding: "0 12px", fontSize: "0.8125rem" }}
              >
                <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>กลับไปแก้ไขที่หน้าตะกร้า</span>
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
            <article
              key={item.instanceId}
              className="jersey-form-card"
              aria-label={`ข้อมูลสกรีนเสื้อตัวที่ ${item.sequenceNumber}`}
            >
              <header className="jersey-form-head">
                <div style={{ display: "grid", gap: "4px" }}>
                  <span className="jersey-seq-badge">
                    JERSEY {formatIndex(item.sequenceNumber)} /{" "}
                    {formatIndex(instances.length)}
                    {item.lineQuantity > 1
                      ? ` · ตัวที่ ${item.lineSequenceNumber} จาก ${item.lineQuantity} ของรายการนี้`
                      : ""}
                  </span>
                  <h3 className="th-label flush-bottom" style={{ fontSize: "1rem" }}>
                    {item.productName}
                  </h3>
                  <p className="caption flush-bottom">
                    คอลเลกชัน {item.collectionName} · สี {item.color} · ไซส์{" "}
                    <strong>{item.size}</strong>
                  </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  {check?.valid ? (
                    <span className="status-pill status-pill-open">
                      ครบถ้วน
                    </span>
                  ) : (
                    <span className="status-pill">ยังไม่ครบ</span>
                  )}
                  <strong style={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatThb(item.unitPriceThb)}
                  </strong>
                </div>
              </header>

              <div className="jersey-inputs-grid">
                <div className="store-field">
                  <div className="store-label-row">
                    <label htmlFor={nameInputId} className="store-label">
                      ชื่อสกรีนบนเสื้อ (บังคับ)
                    </label>
                    <span className="caption">
                      {trimmedNameLen} / {MAX_PRINTED_NAME_LENGTH}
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
                    className="store-input"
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
                      className="store-field-error"
                      role="alert"
                    >
                      {check.name.message}
                    </p>
                  ) : (
                    <span className="caption">
                      A–Z, 0–9 และเว้นวรรคระหว่างคำ ไม่เกิน{" "}
                      {MAX_PRINTED_NAME_LENGTH} ตัวอักษร
                    </span>
                  )}
                </div>

                <div className="store-field">
                  <div className="store-label-row">
                    <label htmlFor={numberInputId} className="store-label">
                      หมายเลขสกรีน (บังคับ)
                    </label>
                    <span className="caption">คงเลข 0 ด้านหน้าได้</span>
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
                    className="store-input"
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
                      className="store-field-error"
                      role="alert"
                    >
                      {check.number.message}
                    </p>
                  ) : (
                    <span className="caption">
                      ระบุหมายเลขหรือข้อความสั้นที่ต้องการสกรีน (เก็บเป็นข้อความตรงตามที่พิมพ์)
                    </span>
                  )}
                </div>
              </div>
            </article>
          );
        })}

        {verifiedReady && allDraftsValid && !hasCatalogBlocker && capCheck.ok ? (
          <section
            className="store-notice store-notice-ok"
            role="status"
            aria-label="สรุปข้อมูลสกรีนที่พร้อมดำเนินการต่อ"
          >
            <CheckCircle2
              size={20}
              strokeWidth={1.75}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: "2px" }}
            />
            <div style={{ display: "grid", gap: "10px", flex: 1 }}>
              <div>
                <p className="th-label flush-bottom">
                  ข้อมูลสกรีนครบถ้วนทั้ง {instances.length} ตัวและบันทึกเรียบร้อยแล้ว
                </p>
                <p className="th-helper flush-bottom">
                  ขั้นตอนถัดไป (ข้อมูลลูกค้า, เลือกจัดส่งหรือรับที่มหาวิทยาลัย,
                  และชำระเงินผ่าน QR) จะเปิดให้บริการใน Phase 5
                  โดยรายการตะกร้าและข้อความสกรีนทั้งหมดจะยังคงถูกเก็บรักษาไว้ในอุปกรณ์นี้
                </p>
              </div>

              <div className="summary-rows" style={{ borderColor: "var(--ok-line)" }}>
                {instances.map((item) => {
                  const nameRes = validatePrintedName(item.printedName);
                  const numRes = validatePrintedNumber(item.printedNumber);
                  return (
                    <div key={`rev-${item.instanceId}`} className="summary-row">
                      <span>
                        #{item.sequenceNumber} {item.collectionName} ·{" "}
                        {item.productName} ({item.color}) · ไซส์ {item.size}
                      </span>
                      <strong>
                        {nameRes.ok ? nameRes.value : item.printedName} /{" "}
                        {numRes.ok ? numRes.value : item.printedNumber}
                      </strong>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}
      </div>

      {/* Right column: Customization progress & pricing summary */}
      <aside
        className="summary-card summary-card-sticky"
        aria-label="สรุปความคืบหน้าการสกรีน"
      >
        <div>
          <p className="eyebrow">Personalization Progress</p>
          <h2 className="display-md">
            กรอกแล้ว {completedCount} / {instances.length} ตัว
          </h2>
        </div>

        <div className="summary-rows">
          <div className="summary-row">
            <span>มหาวิทยาลัย</span>
            <strong>{cart.university.nameEn}</strong>
          </div>
          <div className="summary-row">
            <span>ค่าสินค้า ({totalQuantity} ตัว)</span>
            <span>{formatThb(merchandiseSubtotalThb)}</span>
          </div>
          {discountThb > 0 ? (
            <div className="summary-row">
              <span>ส่วนลดตามจำนวน</span>
              <strong>-{formatThb(discountThb)}</strong>
            </div>
          ) : null}
        </div>

        <div className="summary-total-row">
          <span>ยอดสินค้าสุทธิ</span>
          <span>{formatThb(netMerchandiseThb)}</span>
        </div>

        <button
          type="submit"
          className="btn-primary btn-full th-cta"
          disabled={hasCatalogBlocker || !capCheck.ok || Boolean(activeValidationError)}
        >
          {allDraftsValid
            ? "ยืนยันข้อมูลสกรีนทั้งหมด"
            : `ตรวจสอบข้อมูลสกรีน (${completedCount}/${instances.length})`}
        </button>

        <Link href="/cart" className="btn-secondary btn-full th-cta">
          <ArrowLeft size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>ย้อนกลับไปหน้าตะกร้า</span>
        </Link>

        <p className="caption flush-bottom">
          การแก้ไขจำนวนหรือไซส์ในหน้าตะกร้าจะไม่ทำให้ข้อมูลสกรีนที่กรอกไว้สลับไปอยู่กับเสื้อตัวอื่น
        </p>
      </aside>
    </form>
  );
}
