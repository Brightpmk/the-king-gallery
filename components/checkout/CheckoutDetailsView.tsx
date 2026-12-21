"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Shirt, ShoppingBag } from "lucide-react";
import {
  buildCheckoutStepHref,
  useActiveCheckoutCart,
  useCheckout
} from "@/components/checkout/CheckoutProvider";
import { CheckoutUniversityPicker } from "@/components/checkout/CheckoutUniversityGate";
import {
  expandUniversityCartToJerseyInstances,
  getUniversityCartQuantity,
  getUniversityCartSubtotalThb
} from "@/lib/domain/cart";
import {
  validatePrintedName,
  validatePrintedNumber
} from "@/lib/domain/customization";
import {
  calculateQuantityDiscountThb,
  calculateShippingFeeThb
} from "@/lib/domain/pricing";
import { formatThb } from "@/lib/format";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";
import type {
  StoreCheckoutContextResponse,
  StoreOrderRules,
  StorePickupPoint
} from "@/lib/storefront/types";

type CheckoutDetailsViewProps = {
  initialRules: StoreOrderRules;
};

type DetailsFieldErrors = Partial<{
  fullName: string;
  phone: string;
  instagram: string;
  deliveryMethod: string;
  shippingAddress: string;
  pickupPointId: string;
}>;

export function CheckoutDetailsView({
  initialRules
}: CheckoutDetailsViewProps) {
  const router = useRouter();
  const resolution = useActiveCheckoutCart();
  const { getSession, updateDetails } = useCheckout();

  const activeCart =
    resolution.status === "ready" ? resolution.universityCart : null;
  const universitySlug = activeCart?.university.slug ?? "";
  const session = getSession(universitySlug);
  const { details } = session;

  const [rules, setRules] = useState<StoreOrderRules>(initialRules);
  const [pickupPoints, setPickupPoints] = useState<StorePickupPoint[]>([]);
  const [loadingContext, setLoadingContext] = useState(false);
  const [contextError, setContextError] = useState("");
  const [errors, setErrors] = useState<DetailsFieldErrors>({});

  const fullNameRef = useRef<HTMLInputElement | null>(null);
  const phoneRef = useRef<HTMLInputElement | null>(null);
  const instagramRef = useRef<HTMLInputElement | null>(null);
  const addressRef = useRef<HTMLTextAreaElement | null>(null);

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

  const allCustomized = useMemo(() => {
    if (instances.length === 0) return false;
    return instances.every(
      (item) =>
        validatePrintedName(item.printedName).ok &&
        validatePrintedNumber(item.printedNumber).ok
    );
  }, [instances]);

  useEffect(() => {
    if (resolution.status !== "ready" || !universitySlug) {
      return;
    }

    let cancelled = false;

    async function loadCheckoutContext() {
      setLoadingContext(true);
      setContextError("");
      try {
        const res = await fetch(
          `/api/checkout/context?university=${encodeURIComponent(universitySlug)}`,
          { cache: "no-store" }
        );
        const payload = (await res.json().catch(() => ({}))) as Partial<
          StoreCheckoutContextResponse & { message?: string }
        >;
        if (cancelled) return;
        if (!res.ok || !payload.ok || !payload.rules) {
          setContextError(
            payload.message ||
              "ไม่สามารถโหลดจุดรับสินค้าและค่าจัดส่งล่าสุดได้ กรุณาลองใหม่อีกครั้ง"
          );
          return;
        }
        setRules(payload.rules);
        const points = Array.isArray(payload.pickupPoints)
          ? payload.pickupPoints
          : [];
        setPickupPoints(points);

        if (points.length === 0 && details.deliveryMethod === "pickup") {
          updateDetails(universitySlug, {
            deliveryMethod: "shipping",
            pickupPointId: ""
          });
        } else if (
          details.deliveryMethod === "pickup" &&
          details.pickupPointId &&
          !points.some((p) => p.id === details.pickupPointId)
        ) {
          updateDetails(universitySlug, { pickupPointId: points[0]?.id ?? "" });
        }
      } catch {
        if (!cancelled) {
          setContextError(
            "ไม่สามารถเชื่อมต่อเพื่อโหลดข้อมูลการจัดส่งได้ กรุณาลองใหม่อีกครั้ง"
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingContext(false);
        }
      }
    }

    void loadCheckoutContext();
    return () => {
      cancelled = true;
    };
    // Intentionally keyed on ready status + active universitySlug
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolution.status, universitySlug]);

  const effectiveDeliveryMethod =
    details.deliveryMethod === "pickup" && pickupPoints.length > 0
      ? "pickup"
      : "shipping";

  const shippingPreviewThb = calculateShippingFeeThb(
    totalQuantity,
    "shipping",
    rules.shippingRates
  );
  const activeShippingFeeThb = calculateShippingFeeThb(
    totalQuantity,
    effectiveDeliveryMethod,
    rules.shippingRates
  );
  const discountThb = calculateQuantityDiscountThb(
    totalQuantity,
    merchandiseSubtotalThb,
    rules.quantityDiscount
  );
  const netMerchandiseThb = merchandiseSubtotalThb - discountThb;
  const grandTotalThb = netMerchandiseThb + activeShippingFeeThb;

  function clearFieldError(key: keyof DetailsFieldErrors) {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function handleContinue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeCart) return;

    const nextErrors: DetailsFieldErrors = {};

    const fullName = details.fullName.trim();
    if (!fullName) {
      nextErrors.fullName = "กรุณากรอกชื่อ-นามสกุล";
    } else if (fullName.length > 120) {
      nextErrors.fullName = "ชื่อ-นามสกุลต้องไม่เกิน 120 ตัวอักษร";
    }

    const phone = details.phone.trim();
    const phoneDigits = phone.replace(/[^0-9]+/g, "");
    if (!phone) {
      nextErrors.phone = "กรุณากรอกเบอร์โทรศัพท์";
    } else if (phone.length > 32 || phoneDigits.length < 9) {
      nextErrors.phone = "กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง (อย่างน้อย 9 หลัก)";
    }

    const instagram = details.instagram.trim();
    if (instagram.length > 64) {
      nextErrors.instagram = "ชื่อบัญชี Instagram ต้องไม่เกิน 64 ตัวอักษร";
    }

    if (effectiveDeliveryMethod === "shipping") {
      const address = details.shippingAddress.trim();
      if (!address) {
        nextErrors.shippingAddress = "กรุณากรอกที่อยู่สำหรับจัดส่ง";
      } else if (address.length > 600) {
        nextErrors.shippingAddress = "ที่อยู่จัดส่งต้องไม่เกิน 600 ตัวอักษร";
      }
    } else {
      if (
        !details.pickupPointId ||
        !pickupPoints.some((p) => p.id === details.pickupPointId)
      ) {
        nextErrors.pickupPointId = "กรุณาเลือกจุดรับสินค้า";
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      if (nextErrors.fullName) fullNameRef.current?.focus();
      else if (nextErrors.phone) phoneRef.current?.focus();
      else if (nextErrors.instagram) instagramRef.current?.focus();
      else if (nextErrors.shippingAddress) addressRef.current?.focus();
      return;
    }

    setErrors({});
    router.push(buildCheckoutStepHref("payment", activeCart.university.slug));
  }

  if (resolution.status === "loading") {
    return (
      <div className="checkout-main" aria-busy="true">
        <div
          className="skeleton-block"
          style={{ height: "220px", width: "100%" }}
        />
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

  if (!activeCart || activeCart.lines.length === 0) {
    return (
      <div className="state">
        <span className="state-mark" aria-hidden="true">
          <ShoppingBag size={20} strokeWidth={1.5} />
        </span>
        <h2>ตะกร้าสินค้ายังว่างอยู่</h2>
        <p>กรุณาเลือกเสื้อและไซส์ลงในตะกร้าก่อนเข้าสู่ขั้นตอนกรอกข้อมูลผู้สั่งซื้อ</p>
        <Link href="/" className="btn btn-primary btn-sm is-thai">
          เลือกมหาวิทยาลัย
        </Link>
      </div>
    );
  }

  const customizeHref = buildCheckoutStepHref(
    "customize",
    activeCart.university.slug
  );

  if (!allCustomized) {
    return (
      <div className="state">
        <span className="state-mark" aria-hidden="true">
          <Shirt size={20} strokeWidth={1.5} />
        </span>
        <h2>กรุณากรอกชื่อและหมายเลขสกรีนให้ครบก่อน</h2>
        <p>ยังมีรายการเสื้อที่ยังไม่ได้ระบุชื่อหรือหมายเลขสกรีนครบทุกตัว</p>
        <Link href={customizeHref} className="btn btn-primary btn-sm is-thai">
          กลับไปกรอกข้อมูลสกรีน
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="section-head">
        <div className="section-head-text">
          <h1 className="sf-heading">Order Details</h1>
          <p className="sf-lede">
            กรอกข้อมูลสำหรับติดต่อและวิธีรับสินค้า (
            {formatEditorialTitle(activeCart.university.nameEn)} —{" "}
            {activeCart.university.nameTh})
          </p>
        </div>
      </div>

      {contextError ? (
        <p className="form-alert" role="alert" style={{ marginBottom: "16px" }}>
          {contextError}
        </p>
      ) : null}

      <div className="checkout-layout">
        <form
          className="checkout-main"
          id="checkout-details-form"
          noValidate
          onSubmit={handleContinue}
        >
          <section className="form-block" aria-label="ข้อมูลติดต่อ">
            <h2 className="form-block-title">ข้อมูลติดต่อ</h2>

            <div className="field-grid">
              <div className="field">
                <label className="field-label" htmlFor="checkout-full-name">
                  ชื่อ-นามสกุล (บังคับ)
                </label>
                <input
                  ref={fullNameRef}
                  id="checkout-full-name"
                  className="field-input"
                  name="name"
                  type="text"
                  required
                  maxLength={120}
                  autoComplete="name"
                  enterKeyHint="next"
                  placeholder="กรอกชื่อและนามสกุล"
                  value={details.fullName}
                  onChange={(event) => {
                    updateDetails(universitySlug, {
                      fullName: event.target.value
                    });
                    clearFieldError("fullName");
                  }}
                  aria-invalid={Boolean(errors.fullName)}
                  aria-describedby={
                    errors.fullName ? "checkout-name-error" : undefined
                  }
                />
                {errors.fullName ? (
                  <p
                    className="field-error"
                    id="checkout-name-error"
                    role="alert"
                  >
                    {errors.fullName}
                  </p>
                ) : (
                  <span className="field-hint">
                    ใช้สำหรับติดตามสถานะคำสั่งซื้อ
                  </span>
                )}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="checkout-phone">
                  เบอร์โทรศัพท์ (บังคับ)
                </label>
                <input
                  ref={phoneRef}
                  id="checkout-phone"
                  className="field-input"
                  name="tel"
                  type="tel"
                  inputMode="tel"
                  required
                  maxLength={32}
                  autoComplete="tel"
                  enterKeyHint="next"
                  placeholder="08xxxxxxxx"
                  value={details.phone}
                  onChange={(event) => {
                    updateDetails(universitySlug, {
                      phone: event.target.value
                    });
                    clearFieldError("phone");
                  }}
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={
                    errors.phone
                      ? "checkout-phone-error"
                      : "checkout-phone-hint"
                  }
                />
                {errors.phone ? (
                  <p
                    className="field-error"
                    id="checkout-phone-error"
                    role="alert"
                  >
                    {errors.phone}
                  </p>
                ) : (
                  <span className="field-hint" id="checkout-phone-hint">
                    ใช้สำหรับติดต่อเรื่องการรับ/จัดส่งและติดตามสถานะ (คงเลข 0 ด้านหน้า)
                  </span>
                )}
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="checkout-instagram">
                Instagram (ไม่บังคับ)
              </label>
              <input
                ref={instagramRef}
                id="checkout-instagram"
                className="field-input"
                name="instagram"
                type="text"
                maxLength={64}
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="next"
                placeholder="@yourhandle"
                value={details.instagram}
                onChange={(event) => {
                  updateDetails(universitySlug, {
                    instagram: event.target.value
                  });
                  clearFieldError("instagram");
                }}
                aria-invalid={Boolean(errors.instagram)}
                aria-describedby={
                  errors.instagram ? "checkout-ig-error" : undefined
                }
              />
              {errors.instagram ? (
                <p className="field-error" id="checkout-ig-error" role="alert">
                  {errors.instagram}
                </p>
              ) : (
                <span className="field-hint">
                  ช่องทางติดต่อสำรองหากทีมงานไม่สามารถโทรติดต่อได้
                </span>
              )}
            </div>
          </section>

          <section className="form-block" aria-label="วิธีรับสินค้า">
            <h2 className="form-block-title">วิธีรับสินค้า</h2>

            <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
              <legend className="sr-only">เลือกวิธีรับสินค้า</legend>
              <div className="choice-list">
                <label
                  className={`choice${effectiveDeliveryMethod === "shipping" ? " is-selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="deliveryMethod"
                    value="shipping"
                    checked={effectiveDeliveryMethod === "shipping"}
                    onChange={() => {
                      updateDetails(universitySlug, {
                        deliveryMethod: "shipping"
                      });
                      clearFieldError("deliveryMethod");
                      clearFieldError("pickupPointId");
                    }}
                  />
                  <span className="choice-mark" aria-hidden="true" />
                  <span className="choice-body">
                    <span className="choice-head">
                      <span className="choice-title">จัดส่งพัสดุ</span>
                      <span className="choice-price">
                        {`+${formatThb(shippingPreviewThb)}`}
                      </span>
                    </span>
                    <span className="choice-desc">
                      {`ตัวแรก ${formatThb(rules.shippingRates.firstItemThb)} ตัวถัดไปตัวละ ${formatThb(rules.shippingRates.additionalItemThb)}`}
                    </span>
                  </span>
                </label>

                {pickupPoints.length > 0 ? (
                  <label
                    className={`choice${effectiveDeliveryMethod === "pickup" ? " is-selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="deliveryMethod"
                      value="pickup"
                      checked={effectiveDeliveryMethod === "pickup"}
                      onChange={() => {
                        updateDetails(universitySlug, {
                          deliveryMethod: "pickup",
                          pickupPointId:
                            details.pickupPointId &&
                            pickupPoints.some(
                              (p) => p.id === details.pickupPointId
                            )
                              ? details.pickupPointId
                              : (pickupPoints[0]?.id ?? "")
                        });
                        clearFieldError("deliveryMethod");
                        clearFieldError("shippingAddress");
                      }}
                    />
                    <span className="choice-mark" aria-hidden="true" />
                    <span className="choice-body">
                      <span className="choice-head">
                        <span className="choice-title">รับสินค้าด้วยตนเอง</span>
                        <span className="choice-price">ไม่มีค่าจัดส่ง</span>
                      </span>
                      <span className="choice-desc">
                        {`เลือกรับที่จุดนัดรับของ ${activeCart.university.nameTh}`}
                      </span>
                    </span>
                  </label>
                ) : null}
              </div>
            </fieldset>

            {!loadingContext && pickupPoints.length === 0 ? (
              <p className="field-hint flush-bottom">
                {`ขณะนี้ ${activeCart.university.nameTh} เปิดรับเฉพาะการจัดส่งพัสดุ`}
              </p>
            ) : null}

            {effectiveDeliveryMethod === "shipping" ? (
              <div className="field">
                <label className="field-label" htmlFor="checkout-address">
                  ที่อยู่สำหรับจัดส่ง (บังคับ)
                </label>
                <textarea
                  ref={addressRef}
                  id="checkout-address"
                  className="field-textarea"
                  name="street-address"
                  autoComplete="street-address"
                  rows={4}
                  maxLength={600}
                  required
                  placeholder={
                    "บ้านเลขที่, ซอย/ถนน, แขวง/ตำบล\nเขต/อำเภอ, จังหวัด, รหัสไปรษณีย์"
                  }
                  value={details.shippingAddress}
                  onChange={(event) => {
                    updateDetails(universitySlug, {
                      shippingAddress: event.target.value
                    });
                    clearFieldError("shippingAddress");
                  }}
                  aria-invalid={Boolean(errors.shippingAddress)}
                  aria-describedby={
                    errors.shippingAddress
                      ? "checkout-address-error"
                      : undefined
                  }
                />
                {errors.shippingAddress ? (
                  <p
                    className="field-error"
                    id="checkout-address-error"
                    role="alert"
                  >
                    {errors.shippingAddress}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="field">
                <span className="field-label" id="pickup-points-label">
                  เลือกจุดรับสินค้า ({activeCart.university.nameTh})
                </span>
                <div
                  className="choice-list is-stacked"
                  role="radiogroup"
                  aria-labelledby="pickup-points-label"
                >
                  {pickupPoints.map((point) => {
                    const selected = details.pickupPointId === point.id;
                    return (
                      <label
                        key={point.id}
                        className={`choice${selected ? " is-selected" : ""}`}
                      >
                        <input
                          type="radio"
                          name="pickupPointId"
                          value={point.id}
                          checked={selected}
                          onChange={() => {
                            updateDetails(universitySlug, {
                              pickupPointId: point.id
                            });
                            clearFieldError("pickupPointId");
                          }}
                        />
                        <span className="choice-mark" aria-hidden="true" />
                        <span className="choice-body">
                          <span className="choice-title">{point.label}</span>
                          {point.locationInstructions ? (
                            <span className="choice-desc">
                              {point.locationInstructions}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {errors.pickupPointId ? (
                  <p className="field-error" role="alert">
                    {errors.pickupPointId}
                  </p>
                ) : null}
              </div>
            )}
          </section>
        </form>

        <aside className="checkout-aside" aria-label="สรุปยอดคำสั่งซื้อ">
          <div className="summary">
            <h2 className="summary-title">Order Summary</h2>
            <dl className="summary-list">
              <div className="summary-row">
                <dt>University</dt>
                <dd>{formatEditorialTitle(activeCart.university.nameEn)}</dd>
              </div>
              <div className="summary-row">
                <dt>{`Items (${totalQuantity})`}</dt>
                <dd>{formatThb(merchandiseSubtotalThb)}</dd>
              </div>
              {discountThb > 0 ? (
                <div className="summary-row">
                  <dt>
                    {`Quantity discount (${rules.quantityDiscount.minQuantity}+)`}
                  </dt>
                  <dd>{`-${formatThb(discountThb)}`}</dd>
                </div>
              ) : null}
              <div className="summary-row">
                <dt>
                  {effectiveDeliveryMethod === "pickup"
                    ? "Pickup"
                    : "Shipping"}
                </dt>
                <dd>{formatThb(activeShippingFeeThb)}</dd>
              </div>
              <div className="summary-row is-total">
                <dt>Total</dt>
                <dd>{formatThb(grandTotalThb)}</dd>
              </div>
            </dl>
            <div className="checkout-aside-cta">
              <button
                type="submit"
                form="checkout-details-form"
                className="btn btn-primary btn-block is-thai"
                disabled={loadingContext}
              >
                ถัดไป: ชำระเงิน
              </button>
              <Link
                href={customizeHref}
                className="btn btn-secondary btn-block is-thai"
              >
                ย้อนกลับไปหน้าสกรีน
              </Link>
            </div>
          </div>
        </aside>
      </div>

      <div className="action-bar checkout-mobile-action-bar">
        <div className="action-bar-inner">
          <dl className="action-bar-total">
            <dt>ยอดรวมทั้งหมด</dt>
            <dd>{formatThb(grandTotalThb)}</dd>
          </dl>

          <div className="action-bar-row">
            <Link href={customizeHref} className="btn btn-secondary is-thai">
              ย้อนกลับ
            </Link>
            <button
              type="submit"
              form="checkout-details-form"
              className="btn btn-primary is-thai"
              disabled={loadingContext}
            >
              ถัดไป: ชำระเงิน
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
