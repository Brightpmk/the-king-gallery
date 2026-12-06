import { requireAdminSession } from "@/lib/server/auth/admin-session";
import {
  NotFoundError,
  ValidationError,
  toSafeErrorResponse
} from "@/lib/server/errors";
import { PRIVATE_MEDIA_HEADERS } from "@/lib/server/security/request";
import {
  VercelBlobPaymentSlipStorage,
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
    const orderId = decodeURIComponent(rawOrderId).trim();
    if (!ORDER_ID_PATTERN.test(orderId)) {
      throw new ValidationError("Invalid order identifier.");
    }

    const record = await findOrderSlipRefByOrderId(orderId);
    if (!record || !record.slipFileId || !isBlobSlipReference(record.slipFileId)) {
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
