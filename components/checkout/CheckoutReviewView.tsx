"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CreditCard, FileText, Shirt, ShoppingBag } from "lucide-react";
import { useCart } from "@/components/CartProvider";
import {
  buildCheckoutStepHref,
  useActiveCheckoutCart,
  useCheckout
} from "@/components/checkout/CheckoutProvider";
import { CheckoutUniversityPicker } from "@/components/checkout/CheckoutUniversityGate";
import {
  checkOrderQuantityBounds,
  expandUniversityCartToJerseyInstances,
  getUniversityCartQuantity,
  getUniversityCartSubtotalThb
} from "@/lib/domain/cart";
import {
  validatePrintedName,
  validatePrintedNumber
} from "@/lib/domain/customization";
import {
  formatBangkokDateTime,
  parseBangkokTransferDateTime
} from "@/lib/domain/orders";
import {
  calculateQuantityDiscountThb,
  calculateShippingFeeThb
} from "@/lib/domain/pricing";
import { formatThb } from "@/lib/format";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";
import type {
  StoreCartProductStatus,
  StoreCartValidationResponse,
  StoreCheckoutContextResponse,
  StoreConfirmedOrder,
  StoreOrderQuoteBreakdown,
  StoreOrderRules,
  StorePickupPoint
} from "@/lib/storefront/types";

type CheckoutReviewViewProps = {
  initialRules: StoreOrderRules;
};

type SubmitStage = "idle" | "submitting" | "complete";

type OrderApiResponse =
  | { ok: true; order: StoreConfirmedOrder }
  | {
      ok: false;
      code?: string;
      message?: string;
      fieldErrors?: Record<string, string>;
      latestQuote?: StoreOrderQuoteBreakdown;
    };

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function submitOrderMultipart(
  formData: FormData,
  onUploadProgress: (percent: number) => void,
  onUploadComplete: () => void
): Promise<{ status: number; body: OrderApiResponse }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/orders");
    xhr.responseType = "text";

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(
          100,
          Math.round((event.loaded / event.total) * 100)
        );
        onUploadProgress(pct);
      }
    };

    xhr.upload.onload = () => {
      onUploadProgress(100);
      onUploadComplete();
    };

    xhr.onload = () => {
      let parsed: OrderApiResponse;
      try {
        parsed = JSON.parse(xhr.responseText) as OrderApiResponse;
      } catch {
        parsed = {
          ok: false,
          code: xhr.status === 413 ? "PAYLOAD_TOO_LARGE" : "INTERNAL_ERROR",
          message:
            xhr.status === 413
              ? "ขนาดข้อมูลคำสั่งซื้อหรือรูปสลิปเกินขีดจำกัดของระบบ กรุณาลดขนาดรูปสลิปแล้วลองใหม่"
              : "ไม่สามารถอ่านผลลัพธ์จากเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง"
        };
      }
      resolve({ status: xhr.status, body: parsed });
    };

    xhr.onerror = () => {
      reject(new Error("NETWORK_ERROR"));
    };

    xhr.ontimeout = () => {
      reject(new Error("TIMEOUT_ERROR"));
    };

    xhr.timeout = 60_000;
    xhr.send(formData);
  });
}

export function CheckoutReviewView({ initialRules }: CheckoutReviewViewProps) {
  const router = useRouter();
  const resolution = useActiveCheckoutCart();
  const { syncCatalogSnapshots, clearUniversityCart } = useCart();
  const {
    getSession,
    rotateSubmissionKey,
    setConfirmedOrder,
    clearEphemeralCheckout
  } = useCheckout();

  const activeCart =
    resolution.status === "ready" ? resolution.universityCart : null;
  const universitySlug = activeCart?.university.slug ?? "";
  const { details, payment, submissionKey } = getSession(universitySlug);

  const [rules, setRules] = useState<StoreOrderRules>(initialRules);
  const [pickupPoints, setPickupPoints] = useState<StorePickupPoint[]>([]);
  const [liveProducts, setLiveProducts] = useState<Record<
    string,
    StoreCartProductStatus
  > | null>(null);
  const [reconcileError, setReconcileError] = useState("");
  const [submitStage, setSubmitStage] = useState<SubmitStage>("idle");
  const [submitProgress, setSubmitProgress] = useState(0);
  const submittingLockRef = useRef(false);
  const progressRafRef = useRef<number | null>(null);
  const progressValueRef = useRef(0);
  const uploadFractionRef = useRef(0);
  const uploadDoneRef = useRef(false);
  const uploadDoneAtRef = useRef(0);
  const [uploadPhaseDone, setUploadPhaseDone] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const [submissionFieldErrors, setSubmissionFieldErrors] = useState<string[]>(
    []
  );
  const [quoteChangeAlert, setQuoteChangeAlert] = useState<{
    previousTotalThb: number;
    latestQuote: StoreOrderQuoteBreakdown;
  } | null>(null);
  const [acknowledgedQuoteTotal, setAcknowledgedQuoteTotal] = useState<
    number | null
  >(null);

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

  // Reconcile live catalog, rules, and pickup points for the active university on Review load.
  useEffect(() => {
    if (resolution.status !== "ready" || !universitySlug || !productIdsKey) {
      return;
    }

    let cancelled = false;

    async function reconcileLiveState() {
      try {
        const [cartRes, ctxRes] = await Promise.all([
          fetch("/api/cart/validate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ productIds: productIdsKey.split(",") }),
            cache: "no-store"
          }),
          fetch(
            `/api/checkout/context?university=${encodeURIComponent(universitySlug)}`,
            { cache: "no-store" }
          )
        ]);

        const cartPayload = (await cartRes.json().catch(() => ({}))) as Partial<
          StoreCartValidationResponse & { message?: string }
        >;
        const ctxPayload = (await ctxRes.json().catch(() => ({}))) as Partial<
          StoreCheckoutContextResponse
        >;

        if (cancelled) return;

        if (
          !cartRes.ok ||
          !cartPayload.ok ||
          !cartPayload.products ||
          !cartPayload.rules
        ) {
          setReconcileError(
            cartPayload.message ||
              "ไม่สามารถตรวจสอบสถานะสินค้าและราคาล่าสุดได้ กรุณาลองรีเฟรชอีกครั้ง"
          );
          return;
        }

        setReconcileError("");
        setLiveProducts(cartPayload.products);
        setRules(
          ctxPayload.ok && ctxPayload.rules
            ? ctxPayload.rules
            : cartPayload.rules
        );
        if (ctxPayload.ok && Array.isArray(ctxPayload.pickupPoints)) {
          setPickupPoints(ctxPayload.pickupPoints);
        }
        syncCatalogSnapshots(cartPayload.products);
      } catch {
        if (!cancelled) {
          setReconcileError(
            "ไม่สามารถเชื่อมต่อเพื่อตรวจสอบราคาล่าสุดได้ กรุณาลองใหม่อีกครั้ง"
          );
        }
      }
    }

    void reconcileLiveState();
    return () => {
      cancelled = true;
    };
  }, [resolution.status, universitySlug, productIdsKey, syncCatalogSnapshots]);

  const activeLiveProducts = productIdsKey ? liveProducts : null;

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

  const allCustomized = useMemo(() => {
    if (instances.length === 0) return false;
    return instances.every(
      (item) =>
        validatePrintedName(item.printedName).ok &&
        validatePrintedNumber(item.printedNumber).ok
    );
  }, [instances]);

  const detailsComplete =
    details.fullName.trim().length > 0 &&
    details.phone.replace(/[^0-9]+/g, "").length >= 9 &&
    (details.deliveryMethod === "shipping"
      ? details.shippingAddress.trim().length > 0
      : details.pickupPointId.trim().length > 0);

  const parsedTransfer = useMemo(
    () =>
      parseBangkokTransferDateTime(payment.transferDate, payment.transferTime),
    [payment.transferDate, payment.transferTime]
  );

  const paymentComplete = Boolean(payment.slipFile) && parsedTransfer.ok;

  const selectedPickupPoint = useMemo(
    () => pickupPoints.find((p) => p.id === details.pickupPointId) ?? null,
    [pickupPoints, details.pickupPointId]
  );

  const pickupMissingAfterSync =
    details.deliveryMethod === "pickup" &&
    pickupPoints.length > 0 &&
    !selectedPickupPoint;

  const discountThb = calculateQuantityDiscountThb(
    totalQuantity,
    merchandiseSubtotalThb,
    rules.quantityDiscount
  );
  const netMerchandiseThb = merchandiseSubtotalThb - discountThb;
  const shippingFeeThb = calculateShippingFeeThb(
    totalQuantity,
    details.deliveryMethod,
    rules.shippingRates
  );
  const computedTotalThb = netMerchandiseThb + shippingFeeThb;

  const displaySubtotalThb =
    quoteChangeAlert?.latestQuote.merchandiseSubtotalThb ??
    merchandiseSubtotalThb;
  const displayDiscountThb =
    quoteChangeAlert?.latestQuote.discountThb ?? discountThb;
  const displayShippingThb =
    quoteChangeAlert?.latestQuote.shippingFeeThb ?? shippingFeeThb;
  const displayTotalThb =
    quoteChangeAlert?.latestQuote.totalThb ?? computedTotalThb;

  const effectiveReviewedTotalThb = acknowledgedQuoteTotal ?? displayTotalThb;

  const isSubmitting = submitStage !== "idle";

  function stopProgressAnimation() {
    if (progressRafRef.current !== null) {
      window.cancelAnimationFrame(progressRafRef.current);
      progressRafRef.current = null;
    }
  }

  useEffect(() => {
    router.prefetch("/checkout/success");
    return () => {
      if (progressRafRef.current !== null) {
        window.cancelAnimationFrame(progressRafRef.current);
      }
    };
  }, [router]);

  function startSmoothProgressAnimation() {
    stopProgressAnimation();
    progressValueRef.current = 6;
    uploadFractionRef.current = 0;
    uploadDoneRef.current = false;
    uploadDoneAtRef.current = 0;
    setUploadPhaseDone(false);
    setSubmitProgress(6);

    const tick = (now: number) => {
      let target: number;
      if (!uploadDoneRef.current) {
        // Phase 1: honest upload progress driven directly by XHR bytes sent (6% -> 48%).
        target = 6 + uploadFractionRef.current * 42;
      } else {
        // Phase 2: calm server verification & persistence phase (48% -> 86%)
        // starting strictly when upload finishes, never racing ahead to stall at 92%.
        const postUploadSec = Math.max(0, (now - uploadDoneAtRef.current) / 1000);
        target = 48 + (86 - 48) * (1 - Math.exp(-postUploadSec * 0.28));
      }

      const current = progressValueRef.current;
      const next = current + (target - current) * 0.12;
      progressValueRef.current = Math.min(86, Math.max(current, next));
      setSubmitProgress(Math.round(progressValueRef.current));

      progressRafRef.current = window.requestAnimationFrame(tick);
    };

    progressRafRef.current = window.requestAnimationFrame(tick);
  }

  async function handleConfirmOrder() {
    if (
      submittingLockRef.current ||
      isSubmitting ||
      !activeCart ||
      !payment.slipFile ||
      hasCatalogBlocker ||
      !capCheck.ok ||
      pickupMissingAfterSync
    ) {
      return;
    }

    submittingLockRef.current = true;
    const purchasedUniversityId = activeCart.university.id;
    const purchasedUniversitySlug = activeCart.university.slug;

    setSubmissionError("");
    setSubmissionFieldErrors([]);
    setSubmitStage("submitting");
    startSmoothProgressAnimation();

    const payload = {
      submissionKey,
      universitySlug: purchasedUniversitySlug,
      fullName: details.fullName.trim(),
      phone: details.phone.trim(),
      instagram: details.instagram.trim() || null,
      deliveryMethod: details.deliveryMethod,
      shippingAddress:
        details.deliveryMethod === "shipping"
          ? details.shippingAddress.trim()
          : null,
      pickupPointId:
        details.deliveryMethod === "pickup" ? details.pickupPointId : null,
      transferDate: payment.transferDate.trim(),
      transferTime: payment.transferTime.trim(),
      reviewedTotalThb: effectiveReviewedTotalThb,
      items: instances.map((item) => ({
        productId: item.productId,
        size: item.size,
        printedName: item.printedName,
        printedNumber: item.printedNumber
      }))
    };

    const formData = new FormData();
    formData.append("payload", JSON.stringify(payload));
    formData.append("slip", payment.slipFile);

    try {
      const { status, body } = await submitOrderMultipart(
        formData,
        (pct) => {
          uploadFractionRef.current = Math.max(
            uploadFractionRef.current,
            Math.min(1, pct / 100)
          );
        },
        () => {
          uploadFractionRef.current = 1;
          uploadDoneRef.current = true;
          uploadDoneAtRef.current = performance.now();
          setUploadPhaseDone(true);
        }
      );

      if (body.ok && body.order) {
        stopProgressAnimation();
        progressValueRef.current = 100;
        setSubmitProgress(100);
        setSubmitStage("complete");
        setConfirmedOrder(body.order);
        // Clear ONLY the purchased university cart & its ephemeral checkout draft;
        // all other university carts and personalization drafts remain untouched.
        clearUniversityCart(purchasedUniversityId);
        clearEphemeralCheckout(purchasedUniversitySlug);
        router.replace("/checkout/success");
        return;
      }

      stopProgressAnimation();
      setSubmitProgress(0);
      submittingLockRef.current = false;

      if (!body.ok && (body.code === "QUOTE_CHANGED" || status === 409)) {
        if (body.latestQuote) {
          setQuoteChangeAlert({
            previousTotalThb: effectiveReviewedTotalThb,
            latestQuote: body.latestQuote
          });
          setAcknowledgedQuoteTotal(body.latestQuote.totalThb);
        }
        rotateSubmissionKey(purchasedUniversitySlug);
        setSubmissionError(
          body.message ||
            "ราคาหรือเงื่อนไขการจัดส่งมีการเปลี่ยนแปลง กรุณาตรวจสอบยอดล่าสุดก่อนยืนยันอีกครั้ง"
        );
        setSubmitStage("idle");
        return;
      }

      const fieldMessages =
        !body.ok && body.fieldErrors
          ? Array.from(new Set(Object.values(body.fieldErrors).filter(Boolean)))
          : [];
      setSubmissionFieldErrors(fieldMessages);
      setSubmissionError(
        (!body.ok && body.message) ||
          "ไม่สามารถบันทึกคำสั่งซื้อได้ กรุณาตรวจสอบข้อมูลแล้วลองใหม่อีกครั้ง"
      );
      setSubmitStage("idle");
    } catch {
      stopProgressAnimation();
      setSubmitProgress(0);
      submittingLockRef.current = false;
      // Preserve identical submissionKey on network/timeout errors so retry is safely idempotent!
      setSubmissionError(
        "การเชื่อมต่อขัดข้องหรือหมดเวลา ตะกร้าและข้อมูลของคุณยังอยู่ครบ สามารถกดยืนยันอีกครั้งได้อย่างปลอดภัย (ระบบป้องกันการสั่งซ้ำอัตโนมัติ)"
      );
      setSubmitStage("idle");
    }
  }

  // Keep showing the 100% submission state until `/checkout/success` finishes
  // mounting so clearing this university's cart never flashes an empty-cart view.
  if (submitStage === "complete") {
    return (
      <div
        className="submit-status"
        role="status"
        aria-live="polite"
        style={{ marginTop: 0 }}
      >
        <div className="submit-status-head">
          <span className="submit-status-label">บันทึกคำสั่งซื้อเรียบร้อยแล้ว</span>
          <span className="submit-status-percent">100%</span>
        </div>
        <div
          className="submit-progress"
          role="progressbar"
          aria-label="ความคืบหน้าการบันทึกคำสั่งซื้อ"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={100}
        >
          <span
            className="submit-progress-fill is-complete"
            style={{ width: "100%" }}
          />
        </div>
        <p className="submit-status-note">
          กำลังพาคุณไปยังหน้ายืนยันคำสั่งซื้อ…
        </p>
      </div>
    );
  }

  if (resolution.status === "loading") {
    return (
      <div className="checkout-main" aria-busy="true">
        <div
          className="skeleton-block"
          style={{ height: "280px", width: "100%" }}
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
        <p>กรุณาเลือกสินค้าลงในตะกร้าก่อนตรวจสอบคำสั่งซื้อ</p>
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
  const detailsHref = buildCheckoutStepHref(
    "details",
    activeCart.university.slug
  );
  const paymentHref = buildCheckoutStepHref(
    "payment",
    activeCart.university.slug
  );

  if (!allCustomized) {
    return (
      <div className="state">
        <span className="state-mark" aria-hidden="true">
          <Shirt size={20} strokeWidth={1.5} />
        </span>
        <h2>กรุณากรอกข้อมูลสกรีนให้ครบก่อน</h2>
        <Link href={customizeHref} className="btn btn-primary btn-sm is-thai">
          กลับไปกรอกข้อมูลสกรีน
        </Link>
      </div>
    );
  }

  if (!detailsComplete) {
    return (
      <div className="state">
        <span className="state-mark" aria-hidden="true">
          <FileText size={20} strokeWidth={1.5} />
        </span>
        <h2>กรุณากรอกข้อมูลผู้สั่งซื้อและจัดส่งก่อน</h2>
        <Link href={detailsHref} className="btn btn-primary btn-sm is-thai">
          กลับไปกรอกข้อมูลผู้สั่งซื้อ
        </Link>
      </div>
    );
  }

  if (!paymentComplete) {
    return (
      <div className="state">
        <span className="state-mark" aria-hidden="true">
          <CreditCard size={20} strokeWidth={1.5} />
        </span>
        <h2>กรุณาแนบสลิปและระบุเวลาโอนเงินก่อน</h2>
        <p>กรุณากลับไปอัปโหลดสลิปและกรอกวันเวลาโอนเงินให้ครบถ้วน</p>
        <Link href={paymentHref} className="btn btn-primary btn-sm is-thai">
          กลับไปหน้าชำระเงิน
        </Link>
      </div>
    );
  }

  return (
    <div className="checkout-narrow-flow">
      <div className="section-head">
        <div className="section-head-text">
          <h1 className="sf-heading">Order Review</h1>
          <p className="sf-lede">
            {formatEditorialTitle(activeCart.university.nameEn)} ·{" "}
            {instances.length} ตัว
          </p>
        </div>
      </div>

      {hasCatalogBlocker ||
      !capCheck.ok ||
      reconcileError ||
      pickupMissingAfterSync ? (
        <div
          className="form-alert"
          role="alert"
          style={{ marginBottom: "16px", flexDirection: "column" }}
        >
          <span>
            {reconcileError ||
              (!capCheck.ok
                ? capCheck.message
                : pickupMissingAfterSync
                  ? "จุดรับสินค้าที่เลือกไม่เปิดให้บริการแล้ว กรุณาเลือกวิธีรับสินค้าใหม่"
                  : "มีสินค้าในตะกร้าที่ปิดรับพรีออเดอร์หรือไม่พร้อมจำหน่าย กรุณากลับไปตรวจสอบตะกร้า")}
          </span>
          <Link
            href={pickupMissingAfterSync ? detailsHref : "/cart"}
            className="btn btn-secondary btn-sm is-thai"
            style={{ width: "fit-content" }}
          >
            {pickupMissingAfterSync
              ? "กลับไปเลือกวิธีรับสินค้า"
              : "กลับไปแก้ไขตะกร้า"}
          </Link>
        </div>
      ) : null}

      {quoteChangeAlert ? (
        <div
          className="form-notice is-warn"
          role="alert"
          style={{ marginBottom: "16px", flexDirection: "column" }}
        >
          <p className="th-label flush-bottom">
            {`ยอดชำระล่าสุดเปลี่ยนแปลงจาก ${formatThb(quoteChangeAlert.previousTotalThb)} เป็น ${formatThb(quoteChangeAlert.latestQuote.totalThb)}`}
          </p>
          <p className="th-helper flush-bottom">
            ราคาสินค้า ส่วนลด หรือค่าจัดส่งถูกอัปเดตระหว่างทำรายการ
            หากคุณโอนเงินตามยอดเดิมไปแล้ว กรุณาติดต่อทีมงานเพื่อตรวจสอบส่วนต่าง
            หรือตรวจสอบยอดใหม่ด้านล่างแล้วกดยืนยันอีกครั้ง
          </p>
        </div>
      ) : null}

      <div className="review-stack">
        {/* Panel 1: Every individual jersey & customization */}
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">
              {`รายการเสื้อและข้อมูลสกรีน (${instances.length} ตัว)`}
            </span>
            <Link href={customizeHref} className="panel-edit-link">
              แก้ไขสกรีน
            </Link>
          </div>

          {instances.map((item) => {
            const nameCheck = validatePrintedName(item.printedName);
            const numberCheck = validatePrintedNumber(item.printedNumber);
            return (
              <div className="line-item" key={item.instanceId}>
                <div className="line-item-text">
                  <div className="line-item-name">
                    {`#${item.sequenceNumber} ${formatEditorialTitle(item.productName)} (${formatEditorialTitle(item.color)})`}
                  </div>
                  <div className="line-item-meta">
                    {`${item.collectionName} — ไซส์ ${item.size}`}
                    {item.sizeSurchargeThb > 0
                      ? ` (รวมค่าไซส์ +${formatThb(item.sizeSurchargeThb)})`
                      : ""}
                  </div>
                  <div className="line-item-custom">
                    <span className="line-item-chip">
                      {`ชื่อ: ${nameCheck.ok ? nameCheck.value : item.printedName}`}
                    </span>
                    <span className="line-item-chip">
                      {`เบอร์: ${numberCheck.ok ? numberCheck.value : item.printedNumber}`}
                    </span>
                  </div>
                </div>
                <div className="line-item-total">
                  {formatThb(item.unitPriceThb)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Panel 2: Customer & Delivery */}
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">ข้อมูลผู้สั่งซื้อและวิธีรับสินค้า</span>
            <Link href={detailsHref} className="panel-edit-link">
              แก้ไข
            </Link>
          </div>
          <dl className="panel-body">
            <div className="kv">
              <dt>ชื่อ-นามสกุล</dt>
              <dd>{details.fullName.trim()}</dd>
            </div>
            <div className="kv">
              <dt>เบอร์โทรศัพท์</dt>
              <dd>{details.phone.trim()}</dd>
            </div>
            {details.instagram.trim() ? (
              <div className="kv">
                <dt>Instagram</dt>
                <dd>{details.instagram.trim()}</dd>
              </div>
            ) : null}
            <div className="kv">
              <dt>มหาวิทยาลัย</dt>
              <dd>{`${formatEditorialTitle(activeCart.university.nameEn)} (${activeCart.university.nameTh})`}</dd>
            </div>
            <div className="kv">
              <dt>วิธีรับสินค้า</dt>
              <dd>
                {details.deliveryMethod === "pickup"
                  ? "รับสินค้าด้วยตนเอง (ฟรี)"
                  : "จัดส่งพัสดุ"}
              </dd>
            </div>
            {details.deliveryMethod === "shipping" ? (
              <div className="kv">
                <dt>ที่อยู่จัดส่ง</dt>
                <dd>{details.shippingAddress.trim()}</dd>
              </div>
            ) : selectedPickupPoint ? (
              <>
                <div className="kv">
                  <dt>จุดรับสินค้า</dt>
                  <dd>{selectedPickupPoint.label}</dd>
                </div>
                {selectedPickupPoint.locationInstructions ? (
                  <div className="kv">
                    <dt>รายละเอียดสถานที่</dt>
                    <dd>{selectedPickupPoint.locationInstructions}</dd>
                  </div>
                ) : null}
              </>
            ) : null}
          </dl>
        </div>

        {/* Panel 3: Payment evidence */}
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">หลักฐานการชำระเงิน</span>
            <Link href={paymentHref} className="panel-edit-link">
              แก้ไข
            </Link>
          </div>
          <div className="slip-proof">
            {payment.slipPreviewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={payment.slipPreviewUrl}
                alt="สลิปการชำระเงินที่คุณอัปโหลด"
              />
            ) : null}
            <span className="upload-meta">
              <span className="upload-filename">
                {payment.slipFile?.name ?? "สลิปการชำระเงิน"}
              </span>
              <span className="upload-sub">
                {payment.slipFile ? formatBytes(payment.slipFile.size) : ""}
                {parsedTransfer.ok
                  ? ` — โอนเมื่อ ${formatBangkokDateTime(parsedTransfer.iso)} (เวลาไทย)`
                  : ""}
              </span>
            </span>
          </div>
        </div>

        {/* Panel 4: Complete Price Breakdown */}
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">สรุปยอดชำระ</span>
          </div>
          <dl className="panel-body">
            <div className="kv">
              <dt>{`ยอดรวมสินค้า (${totalQuantity} ตัว)`}</dt>
              <dd>{formatThb(displaySubtotalThb)}</dd>
            </div>
            {displayDiscountThb > 0 ? (
              <div className="kv">
                <dt>
                  {`ส่วนลดจำนวน (${rules.quantityDiscount.minQuantity}+ ตัว)`}
                </dt>
                <dd className="is-ok">{`-${formatThb(displayDiscountThb)}`}</dd>
              </div>
            ) : null}
            <div className="kv">
              <dt>
                {details.deliveryMethod === "pickup"
                  ? "ค่าจัดส่ง (รับเอง)"
                  : "ค่าจัดส่งพัสดุ"}
              </dt>
              <dd>{formatThb(displayShippingThb)}</dd>
            </div>
            <div className="kv">
              <dt>
                <strong>ยอดที่ต้องชำระทั้งหมด</strong>
              </dt>
              <dd>
                <strong>{formatThb(displayTotalThb)}</strong>
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {submissionError ? (
        <div
          className="form-alert"
          role="alert"
          style={{ marginTop: "var(--s-4)", flexDirection: "column" }}
        >
          <span>{submissionError}</span>
          {submissionFieldErrors.length > 0 ? (
            <ul style={{ margin: 0, paddingLeft: "18px" }}>
              {submissionFieldErrors.map((msg) => (
                <li key={msg}>{msg}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {submitStage === "submitting" ? (
        <div className="submit-status" role="status" aria-live="polite">
          <div className="submit-status-head">
            <span className="submit-status-label">
              {!uploadPhaseDone
                ? "กำลังส่งข้อมูลและสลิปการโอนเงิน…"
                : "กำลังตรวจสอบและบันทึกคำสั่งซื้อ…"}
            </span>
            <span className="submit-status-percent">{`${submitProgress}%`}</span>
          </div>
          <div
            className="submit-progress"
            role="progressbar"
            aria-label="ความคืบหน้าการบันทึกคำสั่งซื้อ"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={submitProgress}
          >
            <span
              className="submit-progress-fill"
              style={{ width: `${submitProgress}%` }}
            />
          </div>
          <p className="submit-status-note">
            กรุณาเปิดหน้านี้ค้างไว้ อย่าปิดหรือรีเฟรชหน้าจอ
          </p>
        </div>
      ) : null}

      <div className="checkout-footer-bar">
        <dl className="action-bar-total">
          <dt>ยอดรวมทั้งหมด</dt>
          <dd>{formatThb(displayTotalThb)}</dd>
        </dl>

        <div className="action-bar-row">
          <Link
            href={paymentHref}
            className="btn btn-secondary is-thai"
            aria-disabled={isSubmitting ? "true" : undefined}
          >
            ย้อนกลับ
          </Link>
          <button
            className="btn btn-primary is-thai"
            type="button"
            disabled={
              isSubmitting ||
              hasCatalogBlocker ||
              !capCheck.ok ||
              pickupMissingAfterSync
            }
            aria-busy={isSubmitting}
            onClick={handleConfirmOrder}
          >
            {isSubmitting ? (
              <>
                <span className="spinner" aria-hidden="true" />
                กำลังดำเนินการ
              </>
            ) : quoteChangeAlert ? (
              "ยืนยันคำสั่งซื้อตามยอดล่าสุด"
            ) : (
              "ยืนยันคำสั่งซื้อ"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
