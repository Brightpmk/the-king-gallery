"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Shirt } from "lucide-react";
import { StoreImage } from "@/components/StoreImage";
import { useCart } from "@/components/CartProvider";
import {
  buildCheckoutStepHref,
  useActiveCheckoutCart
} from "@/components/checkout/CheckoutProvider";
import { CheckoutUniversityPicker } from "@/components/checkout/CheckoutUniversityGate";
import {
  checkOrderQuantityBounds,
  expandUniversityCartToJerseyInstances,
  getUniversityCartQuantity,
  getUniversityCartSubtotalThb,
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
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";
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
  const router = useRouter();
  const resolution = useActiveCheckoutCart();
  const { updateDraft, syncCatalogSnapshots } = useCart();

  const activeCart =
    resolution.status === "ready" ? resolution.universityCart : null;
  const universityId = activeCart?.university.id ?? "";

  const [rules, setRules] = useState<StoreOrderRules>(initialRules);
  const [liveProducts, setLiveProducts] = useState<Record<
    string,
    StoreCartProductStatus
  > | null>(null);
  const [validationError, setValidationError] = useState("");
  const [touched, setTouched] = useState<FieldTouchState>({});
  const [submittedAttempt, setSubmittedAttempt] = useState(false);

  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const instances = useMemo(
    () => expandUniversityCartToJerseyInstances(activeCart),
    [activeCart]
  );

  const totalQuantity = useMemo(
    () => getUniversityCartQuantity(activeCart),
    [activeCart]
  );
  const merchandiseSubtotalThb = useMemo(
    () => getUniversityCartSubtotalThb(activeCart),
    [activeCart]
  );

  const productIdsKey = useMemo(() => {
    if (!activeCart) return "";
    const unique = Array.from(
      new Set(activeCart.lines.map((line) => line.productId))
    );
    unique.sort();
    return unique.join(",");
  }, [activeCart]);

  useEffect(() => {
    if (resolution.status !== "ready" || !productIdsKey) {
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
  }, [resolution.status, productIdsKey, syncCatalogSnapshots]);

  const activeLiveProducts = productIdsKey ? liveProducts : null;
  const activeValidationError = productIdsKey ? validationError : "";

  const hasCatalogBlocker = useMemo(() => {
    if (!activeLiveProducts || !activeCart) return false;
    return activeCart.lines.some((line) => {
      const live = activeLiveProducts[line.productId];
      if (!live || live.status !== "available") return true;
      if (live.university.id !== activeCart.university.id) {
        return true;
      }
      return !live.availableSizes.includes(line.size);
    });
  }, [activeCart, activeLiveProducts]);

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

    if (
      !activeCart ||
      hasCatalogBlocker ||
      !capCheck.ok ||
      Boolean(activeValidationError)
    ) {
      return;
    }

    for (const item of instances) {
      const check = validations.get(item.instanceId);
      if (!check) continue;
      if (!check.name.ok) {
        inputRefs.current[`${item.instanceId}:name`]?.focus();
        return;
      }
      if (!check.number.ok) {
        inputRefs.current[`${item.instanceId}:number`]?.focus();
        return;
      }
    }

    router.push(buildCheckoutStepHref("details", activeCart.university.slug));
  }

  if (resolution.status === "loading") {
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

  if (resolution.status === "select_university") {
    return <CheckoutUniversityPicker carts={resolution.carts} />;
  }

  if (resolution.status === "missing_university") {
    return (
      <CheckoutUniversityPicker
        carts={resolution.remainingCarts}
        missingRequestedSlug={resolution.requestedSlug}
      />
    );
  }

  if (!activeCart || instances.length === 0) {
    return (
      <div className="state">
        <span className="state-mark" aria-hidden="true">
          <Shirt size={20} strokeWidth={1.5} />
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
          <h1 className="sf-heading">Personalize Jerseys</h1>
          <p className="sf-lede">
            {formatEditorialTitle(activeCart.university.nameEn)} ·{" "}
            {instances.length} ตัว
          </p>
        </div>
      </div>

      <div className="checkout-layout">
        <div className="checkout-main">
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
                  <div className="customize-item-lead">
                    <div className="customize-item-thumb">
                      <StoreImage
                        src={item.coverImageUrl}
                        alt={`${item.productName} — ${item.color}`}
                        sizes="80px"
                        fit="contain"
                      />
                    </div>

                    <div className="customize-item-copy">
                      <p className="form-block-title">
                        Jersey {item.sequenceNumber} of {instances.length}
                        {item.lineQuantity > 1
                          ? ` — #${item.lineSequenceNumber}/${item.lineQuantity}`
                          : ""}
                      </p>
                      <p
                        className="cart-row-name"
                        style={{ margin: "4px 0 2px" }}
                      >
                        {formatEditorialTitle(item.productName)}
                      </p>
                      <p className="cart-row-meta flush-bottom">
                        {item.collectionName} —{" "}
                        {formatEditorialTitle(item.color)}
                      </p>
                      <p className="cart-row-meta flush-bottom">
                        Size: <strong>{item.size}</strong>
                      </p>
                    </div>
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
                      placeholder="เช่น SOMCHAI หรือ KING"
                      aria-invalid={showNameError ? "true" : "false"}
                      aria-describedby={
                        showNameError ? `${nameInputId}-err` : undefined
                      }
                      value={item.printedName}
                      onChange={(event) => {
                        updateDraft(universityId, item.instanceId, {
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
                        ตัวอักษรภาษาอังกฤษ (A–Z) เท่านั้น สูงสุด{" "}
                        {MAX_PRINTED_NAME_LENGTH} ตัวอักษร
                      </span>
                    )}
                  </div>

                  <div className="field">
                    <div className="field-label-row">
                      <label htmlFor={numberInputId} className="field-label">
                        หมายเลขสกรีน (บังคับ)
                      </label>
                    </div>

                    <input
                      ref={(el) => {
                        inputRefs.current[`${item.instanceId}:number`] = el;
                      }}
                      id={numberInputId}
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={MAX_PRINTED_NUMBER_LENGTH + 3}
                      autoComplete="off"
                      spellCheck={false}
                      className="field-input"
                      placeholder="เช่น 007, 07, 99"
                      aria-invalid={showNumberError ? "true" : "false"}
                      aria-describedby={
                        showNumberError ? `${numberInputId}-err` : undefined
                      }
                      value={item.printedNumber}
                      onChange={(event) => {
                        updateDraft(universityId, item.instanceId, {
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
                        ตัวเลข 0–9 จำนวน 1–{MAX_PRINTED_NUMBER_LENGTH} หลัก
                        (รองรับเลขนำหน้า 0 เช่น 007)
                      </span>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        <aside className="checkout-aside" aria-label="Order summary">
          <div className="summary">
            <h2 className="summary-title">Progress &amp; Summary</h2>
            <dl className="summary-list">
              <div className="summary-row">
                <dt>University</dt>
                <dd>{formatEditorialTitle(activeCart.university.nameEn)}</dd>
              </div>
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
            <div className="checkout-aside-cta">
              <button
                type="submit"
                className="btn btn-primary btn-block is-thai"
                disabled={
                  hasCatalogBlocker ||
                  !capCheck.ok ||
                  Boolean(activeValidationError)
                }
              >
                {allDraftsValid
                  ? "ถัดไป: ข้อมูลผู้สั่งซื้อ"
                  : `กรอกข้อมูลให้ครบ (${completedCount}/${instances.length})`}
              </button>
              <Link
                href="/cart"
                className="btn btn-secondary btn-sm btn-block is-thai"
              >
                ย้อนกลับไปตะกร้า
              </Link>
            </div>
          </div>
        </aside>
      </div>

      <div className="action-bar checkout-mobile-action-bar">
        <div className="action-bar-inner">
          <dl className="action-bar-total">
            <dt>
              {completedCount}/{instances.length} ครบแล้ว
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
                ? "ถัดไป: ข้อมูลผู้สั่งซื้อ"
                : `กรอกให้ครบ (${completedCount}/${instances.length})`}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
