import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import { bulkUpdateAdminOrders } from "@/lib/server/services/order-admin-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError("Invalid JSON request body.");
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ValidationError("Invalid bulk update payload.");
    }

    const record = body as Record<string, unknown>;
    const result = await bulkUpdateAdminOrders({
      orderIds: record.orderIds,
      paymentStatus: record.paymentStatus,
      fulfillmentStatus: record.fulfillmentStatus
    });

    return NextResponse.json(
      {
        ok: true as const,
        updatedCount: result.updatedOrderIds.length,
        skippedCount: result.skipped.length,
        ...result
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to run bulk status update.");
  }
}
