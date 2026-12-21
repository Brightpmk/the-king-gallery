import { after, NextResponse } from "next/server";
import { SUBMISSION_KEY_PATTERN } from "@/lib/domain/orders";
import { isAcceptedImageMimeType, MAX_PAYMENT_SLIP_BYTES } from "@/lib/media/limits";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  assertDeclaredContentLengthWithinLimit,
  assertSameOriginRequest,
  NO_STORE_HEADERS
} from "@/lib/server/security/request";
import {
  cleanupExpiredPaymentUploads,
  PAYMENT_UPLOAD_ID_PATTERN,
  reservePaymentUpload
} from "@/lib/server/services/checkout-payment-upload";
import { enforceRequestRateLimit, RATE_LIMIT_POLICIES } from "@/lib/server/services/rate-limit-service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertSameOriginRequest(request);
    assertDeclaredContentLengthWithinLimit(request, 1024);
    await enforceRequestRateLimit(request, RATE_LIMIT_POLICIES.checkoutSlipUpload);
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 1024) throw new ValidationError("Invalid upload request.");
    const input = parseUploadRequest(raw);
    const startedAt = performance.now();
    const upload = await reservePaymentUpload(
      input.submissionKey, input.mimeType, input.bytes, input.retryUploadId
    );
    console.info("Payment slip upload authorized", {
      authorizationMs: Math.round(performance.now() - startedAt),
      slipBytes: input.bytes
    });
    after(async () => {
      try {
        await cleanupExpiredPaymentUploads();
      } catch {
        console.warn("Could not clean up expired payment uploads");
      }
    });
    return NextResponse.json({ ok: true, ...upload }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return toSafeErrorResponse(error, "ไม่สามารถเริ่มอัปโหลดสลิปได้ กรุณาลองอีกครั้ง");
  }
}

function parseUploadRequest(raw: string) {
  let input: { submissionKey?: unknown; mimeType?: unknown; bytes?: unknown; retryUploadId?: unknown } | null;
  try {
    input = JSON.parse(raw);
  } catch {
    throw new ValidationError("Invalid upload request.");
  }
  if (
    typeof input?.submissionKey !== "string" || !SUBMISSION_KEY_PATTERN.test(input.submissionKey) ||
    typeof input.mimeType !== "string" || !isAcceptedImageMimeType(input.mimeType) ||
    typeof input.bytes !== "number" || !Number.isInteger(input.bytes) ||
    input.bytes <= 0 || input.bytes > MAX_PAYMENT_SLIP_BYTES ||
    (input.retryUploadId !== undefined &&
      (typeof input.retryUploadId !== "string" || !PAYMENT_UPLOAD_ID_PATTERN.test(input.retryUploadId)))
  ) {
    throw new ValidationError("Invalid payment slip upload.");
  }
  return {
    submissionKey: input.submissionKey,
    mimeType: input.mimeType,
    bytes: input.bytes,
    retryUploadId: input.retryUploadId
  };
}
