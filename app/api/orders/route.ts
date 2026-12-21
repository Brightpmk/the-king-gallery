import { NextResponse } from "next/server";
import type { OrderJerseyRequestItem, OrderSubmissionDraft } from "@/lib/domain/orders";
import { VERCEL_FUNCTION_BODY_LIMIT_BYTES } from "@/lib/media/limits";
import {
  AppError,
  ConflictError,
  ValidationError,
  toSafeErrorResponse
} from "@/lib/server/errors";
import { validatePaymentSlipUpload } from "@/lib/server/media/image-validation";
import {
  NO_STORE_HEADERS,
  assertDeclaredContentLengthWithinLimit,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  persistOrderWithPaymentSlip,
  prepareAuthoritativeOrderSubmission
} from "@/lib/server/services/order-service";
import {
  RATE_LIMIT_POLICIES,
  enforceRequestRateLimit
} from "@/lib/server/services/rate-limit-service";
import { PAYMENT_UPLOAD_ID_PATTERN, verifyPaymentUpload } from "@/lib/server/services/checkout-payment-upload";
import { createOrderWithItemsAtomic, findOrderBySubmissionKey } from "@/lib/server/supabase/order-repository";
import type { StoreConfirmedOrder } from "@/lib/storefront/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ORDER_PAYLOAD_JSON_BYTES = 256_000;

function readStringField(
  source: Record<string, unknown>,
  key: string
): string {
  const value = source[key];
  return typeof value === "string" ? value : "";
}

function readOptionalStringField(
  source: Record<string, unknown>,
  key: string
): string | null {
  const value = source[key];
  return typeof value === "string" ? value : null;
}

function parseOrderSubmissionPayload(
  rawPayload: unknown
): OrderSubmissionDraft & { uploadId: string } {
  if (typeof rawPayload !== "string" || rawPayload.trim().length === 0) {
    throw new ValidationError("ไม่พบข้อมูลคำสั่งซื้อ กรุณาลองใหม่อีกครั้ง");
  }

  if (Buffer.byteLength(rawPayload, "utf8") > MAX_ORDER_PAYLOAD_JSON_BYTES) {
    throw new AppError(
      "ขนาดข้อมูลคำสั่งซื้อใหญ่เกินขีดจำกัดของระบบ กรุณาแบ่งคำสั่งซื้อหรือติดต่อทีมงานโดยตรง",
      {
        code: "PAYLOAD_TOO_LARGE",
        status: 413,
        expose: true
      }
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawPayload);
  } catch {
    throw new ValidationError("รูปแบบข้อมูลคำสั่งซื้อไม่ถูกต้อง");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ValidationError("รูปแบบข้อมูลคำสั่งซื้อไม่ถูกต้อง");
  }

  const record = parsed as Record<string, unknown>;
  const deliveryRaw = readStringField(record, "deliveryMethod");
  if (deliveryRaw !== "pickup" && deliveryRaw !== "shipping") {
    throw new ValidationError("กรุณาเลือกวิธีรับสินค้า", {
      deliveryMethod: "กรุณาเลือกวิธีรับสินค้า"
    });
  }
  const deliveryMethod = deliveryRaw;

  const rawReviewedTotal = record.reviewedTotalThb;
  const reviewedTotalThb =
    typeof rawReviewedTotal === "number" &&
    Number.isInteger(rawReviewedTotal) &&
    rawReviewedTotal >= 0
      ? rawReviewedTotal
      : undefined;

  const rawItems = Array.isArray(record.items) ? record.items : [];
  const items: OrderJerseyRequestItem[] = rawItems.map((entry) => {
    const item =
      entry && typeof entry === "object" && !Array.isArray(entry)
        ? (entry as Record<string, unknown>)
        : {};
    return {
      productId: readStringField(item, "productId"),
      size: readStringField(item, "size"),
      printedName: readStringField(item, "printedName"),
      printedNumber: readStringField(item, "printedNumber")
    };
  });

  return {
    uploadId: readStringField(record, "uploadId"),
    submissionKey: readStringField(record, "submissionKey"),
    universitySlug: readStringField(record, "universitySlug"),
    fullName: readStringField(record, "fullName"),
    phone: readStringField(record, "phone"),
    instagram: readOptionalStringField(record, "instagram"),
    deliveryMethod,
    shippingAddress: readOptionalStringField(record, "shippingAddress"),
    pickupPointId: readOptionalStringField(record, "pickupPointId"),
    transferDate: readStringField(record, "transferDate"),
    transferTime: readStringField(record, "transferTime"),
    reviewedTotalThb,
    items
  };
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  let parseMs = 0;
  let wave1Ms = 0;
  let blobUploadMs = 0;
  let rpcCommitMs = 0;
  let blobReadMs = 0;
  let slipValidationMs = 0;
  let slipBytes = 0;

  try {
    assertSameOriginRequest(request, "ไม่อนุญาตให้ส่งคำสั่งซื้อจากโดเมนภายนอก");
    const mediaType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    const earlyUpload = mediaType === "application/json";
    assertDeclaredContentLengthWithinLimit(
      request,
      earlyUpload ? MAX_ORDER_PAYLOAD_JSON_BYTES : VERCEL_FUNCTION_BODY_LIMIT_BYTES,
      "ขนาดข้อมูลคำสั่งซื้อและไฟล์สลิปเกินขีดจำกัดของระบบ กรุณาลดขนาดรูปสลิปหรือติดต่อทีมงาน"
    );

    const rateLimit = enforceRequestRateLimit(
      request,
      RATE_LIMIT_POLICIES.checkoutSubmit,
      "มีการส่งคำสั่งซื้อถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง"
    );

    // Keep multipart support for shoppers still running the previous deployment.
    const parsedBody = (async () => {
      const formData = earlyUpload ? null : await request.formData().catch(() => {
        throw new ValidationError("ไม่สามารถอ่านข้อมูลคำสั่งซื้อและไฟล์สลิปได้ กรุณาลองใหม่อีกครั้ง");
      });
      const draft = parseOrderSubmissionPayload(formData ? formData.get("payload") : await request.text());
      parseMs = Date.now() - startedAt;
      return { formData, draft };
    })();
    const [limitOutcome, bodyOutcome] = await Promise.allSettled([rateLimit, parsedBody]);
    if (limitOutcome.status === "rejected") throw limitOutcome.reason;
    if (bodyOutcome.status === "rejected") throw bodyOutcome.reason;
    const { formData, draft } = bodyOutcome.value;
    const { uploadId } = draft;
    if (earlyUpload && !PAYMENT_UPLOAD_ID_PATTERN.test(uploadId)) {
      const message = "กรุณาอัปโหลดสลิปการชำระเงินก่อนยืนยัน";
      throw new ValidationError(message, { slip: message });
    }

    const slipEntry = formData?.get("slip");
    const wave1StartedAt = Date.now();
    const [{ snapshot, existingSubmission }, legacySlip] = await Promise.all([
      prepareAuthoritativeOrderSubmission(draft),
      formData ? validatePaymentSlipUpload(slipEntry instanceof File ? slipEntry : null) : null
    ]);
    wave1Ms = Date.now() - wave1StartedAt;

    let confirmation;
    if (earlyUpload && existingSubmission) {
      if (existingSubmission.requestFingerprint !== snapshot.requestFingerprint) {
        throw new ConflictError("รหัสการส่งคำสั่งซื้อนี้ถูกใช้งานแล้ว");
      }
      confirmation = existingSubmission.confirmation;
    } else if (earlyUpload) {
      const verified = await verifyPaymentUpload(uploadId, snapshot.submissionKey).catch(async (error: unknown) => {
        if (!(error instanceof ValidationError)) throw error;
        // A concurrent submission can consume the reservation after preflight.
        const committed = await findOrderBySubmissionKey(snapshot.submissionKey);
        if (!committed) throw error;
        if (committed.requestFingerprint !== snapshot.requestFingerprint) {
          throw new ConflictError("รหัสการส่งคำสั่งซื้อนี้ถูกใช้งานแล้ว");
        }
        return { replay: committed.confirmation };
      });
      if ("replay" in verified) {
        confirmation = verified.replay;
      } else {
        ({ blobReadMs, slipValidationMs, slipBytes } = verified);
        const rpcStartedAt = Date.now();
        try {
          confirmation = await createOrderWithItemsAtomic(snapshot, verified.slipFileId, uploadId);
        } finally {
          rpcCommitMs = Date.now() - rpcStartedAt;
        }
      }
    } else {
      if (!legacySlip?.ok) {
        const message = legacySlip?.message ?? "กรุณาอัปโหลดสลิปการชำระเงิน";
        throw new ValidationError(message, { slip: message });
      }
      slipBytes = legacySlip.slip.bytes;
      confirmation = await persistOrderWithPaymentSlip({
        snapshot,
        preloadedExistingSubmission: existingSubmission,
        slip: legacySlip.slip,
        onTimings: (timings) => {
          ({ blobUploadMs, rpcCommitMs } = timings);
        }
      });
    }

    const responseOrder: StoreConfirmedOrder = {
      outcome: confirmation.outcome,
      orderId: confirmation.orderId,
      createdAt: confirmation.createdAt,
      universityNameEn: snapshot.universityNameEnSnapshot,
      universityNameTh: snapshot.universityNameThSnapshot,
      deliveryMethod: snapshot.deliveryMethod,
      pickupPointLabel: snapshot.pickupPointLabelSnapshot,
      itemCount: confirmation.itemCount,
      merchandiseSubtotalThb: confirmation.merchandiseSubtotalThb,
      discountThb: confirmation.discountThb,
      netMerchandiseThb: confirmation.netMerchandiseThb,
      shippingFeeThb: confirmation.shippingFeeThb,
      totalThb: confirmation.totalThb,
      paymentStatus: confirmation.paymentStatus,
      fulfillmentStatus: confirmation.fulfillmentStatus,
      items: snapshot.items.map((item) => ({
        itemId: item.itemId,
        sequenceNumber: item.sequenceNumber,
        collectionName: item.collectionNameSnapshot,
        productId: item.productIdSnapshot,
        productName: item.productNameSnapshot,
        color: item.colorSnapshot,
        size: item.size,
        printedName: item.printedName,
        printedNumber: item.printedNumber,
        unitPriceThb: item.unitPriceThb,
        sizeSurchargeThb: item.sizeSurchargeThb
      }))
    };

    console.info("Order submission completed", {
      operation: "create-order",
      outcome: confirmation.outcome,
      itemCount: confirmation.itemCount,
      slipBytes,
      parseMs,
      wave1Ms,
      blobUploadMs,
      blobReadMs,
      slipValidationMs,
      rpcCommitMs,
      durationMs: Date.now() - startedAt
    });

    return NextResponse.json(
      { ok: true as const, order: responseOrder },
      {
        status: confirmation.outcome === "created" ? 201 : 200,
        headers: NO_STORE_HEADERS
      }
    );
  } catch (error) {
    console.warn("Order submission rejected or failed", {
      operation: "create-order",
      code: error instanceof AppError ? error.code : "INTERNAL_ERROR",
      status: error instanceof AppError ? error.status : 500,
      parseMs,
      wave1Ms,
      blobUploadMs,
      blobReadMs,
      slipValidationMs,
      rpcCommitMs,
      durationMs: Date.now() - startedAt
    });

    return toSafeErrorResponse(
      error,
      "ไม่สามารถบันทึกคำสั่งซื้อได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง"
    );
  }
}
