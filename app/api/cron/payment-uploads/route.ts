import { timingSafeEqual } from "node:crypto";
import { NO_STORE_HEADERS } from "@/lib/server/security/request";
import { cleanupExpiredPaymentUploads } from "@/lib/server/services/checkout-payment-upload";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return new Response(null, { status: 401, headers: NO_STORE_HEADERS });
  }
  try {
    const deleted = await cleanupExpiredPaymentUploads();
    return Response.json({ ok: true, deleted }, { headers: NO_STORE_HEADERS });
  } catch {
    console.warn("Scheduled payment upload cleanup failed");
    return Response.json({ ok: false }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
