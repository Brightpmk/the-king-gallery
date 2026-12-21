"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ExternalLink,
  FileText,
  Shirt,
  ShoppingBag,
  Upload
} from "lucide-react";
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
import { parseBangkokTransferDateTime } from "@/lib/domain/orders";
import {
  calculateQuantityDiscountThb,
  calculateShippingFeeThb
} from "@/lib/domain/pricing";
import { formatThb } from "@/lib/format";
import { optimizePaymentSlipForUpload } from "@/lib/media/client-image-optimizer";
import { PaymentSlipUploadStatus } from "./PaymentSlipUploadStatus";
import {
  ACCEPTED_IMAGE_MIME_TYPES,
  validatePaymentSlipClientFile
} from "@/lib/media/limits";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";
import type {
  StoreCheckoutContextResponse,
  StoreOrderRules,
  StorePaymentInfo
} from "@/lib/storefront/types";

type CheckoutPaymentViewProps = {
  initialRules: StoreOrderRules;
  initialPayment: StorePaymentInfo;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CheckoutPaymentView({
  initialRules,
  initialPayment
}: CheckoutPaymentViewProps) {
  const router = useRouter();
  const resolution = useActiveCheckoutCart();
  const { getSession, updateTransferDateTime, setSlipFile, getSlipUpload, retrySlipUpload } =
    useCheckout();

  const activeCart =
    resolution.status === "ready" ? resolution.universityCart : null;
  const universitySlug = activeCart?.university.slug ?? "";
  const { details, payment } = getSession(universitySlug);
  const slipUpload = getSlipUpload(universitySlug);

  const [rules, setRules] = useState<StoreOrderRules>(initialRules);
  const [merchantPayment, setMerchantPayment] =
    useState<StorePaymentInfo>(initialPayment);
  const [slipError, setSlipError] = useState("");
  const [optimizingSlip, setOptimizingSlip] = useState(false);
  const [transferError, setTransferError] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const dateRef = useRef<HTMLInputElement | null>(null);
  const timeRef = useRef<HTMLInputElement | null>(null);
  const slipSelectionSeqRef = useRef(0);
  useEffect(() => () => { slipSelectionSeqRef.current += 1; }, [universitySlug]);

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

  const detailsComplete =
    details.fullName.trim().length > 0 &&
    details.phone.replace(/[^0-9]+/g, "").length >= 9 &&
    (details.deliveryMethod === "shipping"
      ? details.shippingAddress.trim().length > 0
      : details.pickupPointId.trim().length > 0);

  useEffect(() => {
    if (resolution.status !== "ready" || !universitySlug) return;
    let cancelled = false;

    async function refreshContext() {
      try {
        const res = await fetch(
          `/api/checkout/context?university=${encodeURIComponent(universitySlug)}`,
          { cache: "no-store" }
        );
        const payload = (await res.json().catch(() => ({}))) as Partial<
          StoreCheckoutContextResponse
        >;
        if (cancelled || !res.ok || !payload.ok) return;
        if (payload.rules) setRules(payload.rules);
        if (payload.payment) setMerchantPayment(payload.payment);
      } catch {
        // Keep initial server-rendered rules/payment if refresh fails transiently.
      }
    }

    void refreshContext();
    return () => {
      cancelled = true;
    };
  }, [resolution.status, universitySlug]);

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
  const payableTotalThb = netMerchandiseThb + shippingFeeThb;

  async function handleSelectSlip(file: File | null) {
    const selectionSeq = ++slipSelectionSeqRef.current;

    if (!file) {
      setOptimizingSlip(false);
      setSlipFile(universitySlug, null);
      setSlipError("");
      return;
    }

    setSlipError("");
    setOptimizingSlip(true);

    const started = performance.now();
    const result = await optimizePaymentSlipForUpload(file);
    performance.measure("checkout:slip-optimization", { start: started });
    if (selectionSeq !== slipSelectionSeqRef.current) {
      return;
    }

    setOptimizingSlip(false);

    if (!result.ok) {
      setSlipError(result.message);
      return;
    }

    const check = validatePaymentSlipClientFile(result.file);
    if (!check.ok) {
      setSlipError(check.message);
      return;
    }

    setSlipError("");
    setSlipFile(universitySlug, result.file);
  }

  function handleContinue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeCart || optimizingSlip) return;

    const parsedTransfer = parseBangkokTransferDateTime(
      payment.transferDate,
      payment.transferTime
    );
    let hasError = false;

    if (!parsedTransfer.ok) {
      setTransferError(parsedTransfer.message);
      hasError = true;
      if (!payment.transferDate.trim()) {
        dateRef.current?.focus();
      } else {
        timeRef.current?.focus();
      }
    } else {
      setTransferError("");
    }

    if (!payment.slipFile) {
      setSlipError("กรุณาอัปโหลดสลิปการชำระเงิน");
      hasError = true;
    } else {
      const slipCheck = validatePaymentSlipClientFile(payment.slipFile);
      if (!slipCheck.ok) {
        setSlipError(slipCheck.message);
        hasError = true;
      } else {
        setSlipError("");
      }
    }

    if (hasError) return;
    router.push(buildCheckoutStepHref("review", activeCart.university.slug));
  }

  if (resolution.status === "loading") {
    return (
      <div className="checkout-main" aria-busy="true">
        <div
          className="skeleton-block"
          style={{ height: "260px", width: "100%" }}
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
        <p>กรุณาเลือกสินค้าและไซส์ลงในตะกร้าก่อนชำระเงิน</p>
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

  if (!allCustomized) {
    return (
      <div className="state">
        <span className="state-mark" aria-hidden="true">
          <Shirt size={20} strokeWidth={1.5} />
        </span>
        <h2>กรุณากรอกข้อมูลสกรีนให้ครบก่อน</h2>
        <p>กรุณาระบุชื่อและหมายเลขสกรีนสำหรับเสื้อทุกตัวก่อนชำระเงิน</p>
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
        <p>กรุณากรอกชื่อ เบอร์โทรศัพท์ และวิธีรับสินค้าให้ครบถ้วนก่อนชำระเงิน</p>
        <Link href={detailsHref} className="btn btn-primary btn-sm is-thai">
          กลับไปกรอกข้อมูลผู้สั่งซื้อ
        </Link>
      </div>
    );
  }

  const payeeSummary = [
    merchantPayment.payeeName,
    merchantPayment.accountLabel
  ]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(" — ");

  return (
    <form className="checkout-narrow-flow" onSubmit={handleContinue} noValidate>
      <div className="section-head">
        <div className="section-head-text">
          <h1 className="sf-heading">Payment</h1>
          <p className="sf-lede">
            {formatEditorialTitle(activeCart.university.nameEn)} —{" "}
            {activeCart.university.nameTh}
          </p>
        </div>
      </div>

      <dl className="pay-amount">
        <dt>ยอดที่ต้องชำระ</dt>
        <dd>{formatThb(payableTotalThb)}</dd>
      </dl>

      <div className="pay-grid">
        <div className="qr-block">
          {merchantPayment.qrImageUrl ? (
            <>
              <div className="qr-card">
                {/* Served unoptimized on neutral light frame to preserve QR scannability */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={merchantPayment.qrImageUrl}
                  alt="QR Code สำหรับชำระเงิน The King-Gallery"
                />
              </div>

              {payeeSummary ? (
                <p className="qr-payee">
                  <span className="sr-only">บัญชีรับชำระเงิน: </span>
                  {payeeSummary}
                </p>
              ) : null}

              <a
                className="qr-save"
                href={merchantPayment.qrImageUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>เปิดรูปขนาดเต็มเพื่อบันทึก</span>
                <ExternalLink size={13} strokeWidth={1.5} aria-hidden="true" />
              </a>
            </>
          ) : (
            <div className="qr-empty" role="status">
              <p className="th-label flush-bottom">
                ยังไม่มีรูป QR ชำระเงินในระบบ
              </p>
              {payeeSummary ? (
                <p className="qr-payee" style={{ marginTop: "8px" }}>
                  {payeeSummary}
                </p>
              ) : (
                <p className="body-sm flush-bottom" style={{ marginTop: "6px" }}>
                  กรุณาติดต่อร้านค้าเพื่อรับข้อมูลบัญชีสำหรับการโอนเงิน
                </p>
              )}
            </div>
          )}
        </div>

        <div>
          <h2 className="pay-steps-title">วิธีชำระเงิน</h2>
          <ol className="pay-steps">
            <li>{`สแกน QR Code แล้วโอนเงินยอด ${formatThb(payableTotalThb)}`}</li>
            <li>บันทึกภาพสลิปยืนยันการโอนเงิน</li>
            <li>กรอกวันที่และเวลาโอนเงิน พร้อมอัปโหลดสลิปด้านล่าง</li>
            <li>ตรวจสอบรายละเอียดทั้งหมดและกดยืนยันคำสั่งซื้อ</li>
          </ol>

          {merchantPayment.instructions ? (
            <p className="form-notice" style={{ marginTop: "16px" }}>
              {merchantPayment.instructions}
            </p>
          ) : null}
        </div>
      </div>

      <div className="pay-forms-stack">
        <section className="form-block" aria-label="วันและเวลาที่โอนเงิน">
          <h2 className="form-block-title">
            วันและเวลาที่โอนเงิน (Asia/Bangkok)
          </h2>

          <div className="field-grid">
            <div className="field">
              <label className="field-label" htmlFor="transfer-date">
                วันที่โอนเงิน (บังคับ)
              </label>
              <input
                ref={dateRef}
                id="transfer-date"
                type="date"
                required
                className="field-input"
                value={payment.transferDate}
                onChange={(event) => {
                  updateTransferDateTime(universitySlug, {
                    transferDate: event.target.value
                  });
                  setTransferError("");
                }}
                aria-invalid={Boolean(transferError)}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="transfer-time">
                เวลาที่โอนเงิน (บังคับ)
              </label>
              <input
                ref={timeRef}
                id="transfer-time"
                type="time"
                required
                className="field-input"
                value={payment.transferTime}
                onChange={(event) => {
                  updateTransferDateTime(universitySlug, {
                    transferTime: event.target.value
                  });
                  setTransferError("");
                }}
                aria-invalid={Boolean(transferError)}
              />
              <span className="field-hint">ตามเวลาบนสลิป (GMT+7)</span>
            </div>
          </div>

          {transferError ? (
            <p className="field-error" role="alert">
              {transferError}
            </p>
          ) : null}
        </section>

        <section className="upload-block" aria-label="อัปโหลดสลิปการชำระเงิน">
          <h2 className="pay-steps-title">สลิปการชำระเงิน (บังคับ)</h2>

          <label
            className={`upload${payment.slipFile ? " has-file" : ""}${dragOver ? " is-dragover" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              const dropped = event.dataTransfer.files?.item(0) ?? null;
              if (dropped) {
                void handleSelectSlip(dropped);
              }
            }}
          >
            {optimizingSlip ? (
              <>
                <span className="upload-mark" aria-hidden="true">
                  <span className="spinner" />
                </span>
                <span className="upload-title">กำลังเตรียมรูปสลิป…</span>
                <span className="upload-hint">
                  ปรับขนาดรูปภาพให้คมชัดและอัปโหลดได้รวดเร็ว
                </span>
              </>
            ) : payment.slipFile ? (
              <>
                <span className="upload-thumb">
                  {payment.slipPreviewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={payment.slipPreviewUrl}
                      alt="ตัวอย่างสลิปการชำระเงิน"
                    />
                  ) : null}
                </span>
                <span className="upload-meta">
                  <span className="upload-filename">
                    {`เลือกสลิปเรียบร้อยแล้ว — ${payment.slipFile.name}`}
                  </span>
                  <span className="upload-sub">
                    {`${formatBytes(payment.slipFile.size)} — แตะเพื่อเปลี่ยนสลิป`}
                  </span>
                </span>
              </>
            ) : (
              <>
                <span className="upload-mark" aria-hidden="true">
                  <Upload size={18} strokeWidth={1.5} />
                </span>
                <span className="upload-title">อัปโหลดสลิปการชำระเงิน</span>
                <span className="upload-hint">
                  แตะเพื่อเลือกรูปสลิป (JPG, PNG หรือ WEBP ไม่เกิน 4 MB)
                </span>
              </>
            )}

            <input
              type="file"
              accept={ACCEPTED_IMAGE_MIME_TYPES.join(",")}
              onChange={(event) => {
                void handleSelectSlip(event.target.files?.item(0) ?? null);
                event.target.value = "";
              }}
            />
          </label>

          {payment.slipFile && !optimizingSlip ? (
            <>
              <PaymentSlipUploadStatus
                status={slipUpload.status}
                onRetry={() => retrySlipUpload(universitySlug)}
              />
              <div className="upload-actions">
                <button
                  className="btn btn-quiet is-thai"
                  type="button"
                  onClick={() => void handleSelectSlip(null)}
                >
                  ลบสลิป
                </button>
              </div>
            </>
          ) : null}

          {slipError ? (
            <p className="form-alert" role="alert">
              {slipError}
            </p>
          ) : null}
        </section>
      </div>

      <div className="checkout-footer-bar">
        <dl className="action-bar-total">
          <dt>ยอดที่ต้องชำระ</dt>
          <dd>{formatThb(payableTotalThb)}</dd>
        </dl>

        <div className="action-bar-row">
          <Link href={detailsHref} className="btn btn-secondary is-thai">
            ย้อนกลับ
          </Link>
          <button
            className="btn btn-primary is-thai"
            type="submit"
            disabled={optimizingSlip}
            aria-busy={optimizingSlip}
          >
            {optimizingSlip ? "กำลังเตรียมสลิป…" : "ตรวจสอบคำสั่งซื้อ"}
          </button>
        </div>
      </div>
    </form>
  );
}
