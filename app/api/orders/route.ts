import { NextResponse } from "next/server";
import type { OrderJerseyRequestItem, OrderSubmissionDraft } from "@/lib/domain/orders";
import { VERCEL_FUNCTION_BODY_LIMIT_BYTES } from "@/lib/media/limits";
import {
  AppError,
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
  prepareAuthoritativeOrderSnapshot
} from "@/lib/server/services/order-service";
import {
  RATE_LIMIT_POLICIES,
  enforceRequestRateLimit
} from "@/lib/server/services/rate-limit-service";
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

function parseOrderSubmissionPayload(rawPayload: unknown): OrderSubmissionDraft {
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

  try {
    assertSameOriginRequest(request, "ไม่อนุญาตให้ส่งคำสั่งซื้อจากโดเมนภายนอก");
    assertDeclaredContentLengthWithinLimit(
      request,
      VERCEL_FUNCTION_BODY_LIMIT_BYTES,
      "ขนาดข้อมูลคำสั่งซื้อและไฟล์สลิปเกินขีดจำกัดของระบบ กรุณาลดขนาดรูปสลิปหรือติดต่อทีมงาน"
    );

    await enforceRequestRateLimit(
      request,
      RATE_LIMIT_POLICIES.checkoutSubmit,
      "มีการส่งคำสั่งซื้อถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง"
    );

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ValidationError(
        "ไม่สามารถอ่านข้อมูลคำสั่งซื้อและไฟล์สลิปได้ กรุณาลองใหม่อีกครั้ง"
      );
    }

    const draft = parseOrderSubmissionPayload(formData.get("payload"));
    const slipEntry = formData.get("slip");
    const slipFile = slipEntry instanceof File ? slipEntry : null;

    // Validate actual image bytes, MIME, and dimensions BEFORE uploading.
    const slipCheck = await validatePaymentSlipUpload(slipFile);
    if (!slipCheck.ok) {
      throw new ValidationError(slipCheck.message, { slip: slipCheck.message });
    }

    // Authoritatively validate active catalog, pickup eligibility, customization,
    // quantity limits, Bangkok transfer time, and recompute every THB total.
    const snapshot = await prepareAuthoritativeOrderSnapshot(draft);

    // Durable idempotency check, private Blob OIDC upload, atomic PostgreSQL
    // RPC commit, and safe compensating cleanup on failure/replay.
    const confirmation = await persistOrderWithPaymentSlip({
      snapshot,
      slip: {
        buffer: slipCheck.slip.buffer,
        mimeType: slipCheck.slip.mimeType,
        extension: slipCheck.slip.extension
      }
    });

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
      durationMs: Date.now() - startedAt
    });

    return toSafeErrorResponse(
      error,
      "ไม่สามารถบันทึกคำสั่งซื้อได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง"
    );
  }
}
