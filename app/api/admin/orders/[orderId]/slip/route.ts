import { requireAdminSession } from "@/lib/server/auth/admin-session";
import {
  NotFoundError,
  ValidationError,
  toSafeErrorResponse
} from "@/lib/server/errors";
import { PRIVATE_MEDIA_HEADERS } from "@/lib/server/security/request";
import {
  PAYMENT_SLIP_BLOB_PREFIX,
  VercelBlobPaymentSlipStorage,
  decodeBlobSlipReference,
  isBlobSlipReference
} from "@/lib/server/storage/private-slip-blob";
import { findOrderSlipRefByOrderId } from "@/lib/server/supabase/order-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ORDER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/;

type RouteContext = {
  params: Promise<{ orderId: string }>;
};

/**
 * Authenticated staff-only private payment slip viewer.
 * Streams bytes from the private Vercel Blob store via OIDC with strict
 * private/no-store/nosniff/noindex headers and never exposes public URLs.
 */
export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireAdminSession();

    const { orderId: rawOrderId } = await context.params;
    let decodedOrderId: string;
    try {
      decodedOrderId = decodeURIComponent(rawOrderId).trim();
    } catch {
      throw new ValidationError("Invalid order identifier.");
    }
    const orderId = decodedOrderId;
    if (!ORDER_ID_PATTERN.test(orderId)) {
      throw new ValidationError("Invalid order identifier.");
    }

    const record = await findOrderSlipRefByOrderId(orderId);
    if (!record || !record.slipFileId || !isBlobSlipReference(record.slipFileId)) {
      throw new NotFoundError("Payment slip not found.");
    }

    // Allow either the legacy per-order prefix (`payment-slips/{orderId}/`)
    // or the direct early-upload prefix (`payment-slips/direct/`) recorded
    // authoritatively on `orders.slip_file_id` during atomic order creation.
    const pathname = decodeBlobSlipReference(record.slipFileId);
    const isOrderScopedPath = pathname.startsWith(
      `${PAYMENT_SLIP_BLOB_PREFIX}${orderId}/`
    );
    const isDirectUploadPath = pathname.startsWith(
      `${PAYMENT_SLIP_BLOB_PREFIX}direct/`
    );
    if (!isOrderScopedPath && !isDirectUploadPath) {
      throw new NotFoundError("Payment slip not found.");
    }

    const slipStorage = new VercelBlobPaymentSlipStorage();
    const content = await slipStorage.read(record.slipFileId);

    return new Response(new Uint8Array(content.buffer), {
      status: 200,
      headers: {
        "Content-Type": content.mimeType,
        "Content-Disposition": "inline",
        ...PRIVATE_MEDIA_HEADERS
      }
    });
  } catch (error) {
    return toSafeErrorResponse(
      error,
      "Unable to retrieve payment evidence right now."
    );
  }
}
