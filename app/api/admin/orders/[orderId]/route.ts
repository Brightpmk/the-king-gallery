import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  getAdminOrderDetail,
  permanentlyDeleteAdminOrder,
  updateAdminOrder
} from "@/lib/server/services/order-admin-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ orderId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireAdminSession();
    const { orderId } = await context.params;
    const order = await getAdminOrderDetail(decodeURIComponent(orderId));

    return NextResponse.json(
      { ok: true as const, order },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to load order details.");
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { orderId } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError("Invalid JSON request body.");
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ValidationError("Invalid order update payload.");
    }

    const record = body as Record<string, unknown>;
    const updated = await updateAdminOrder(decodeURIComponent(orderId), {
      paymentStatus: record.paymentStatus,
      fulfillmentStatus: record.fulfillmentStatus,
      shippingProvider: record.shippingProvider,
      trackingNumber: record.trackingNumber,
      staffNotes: record.staffNotes
    });

    return NextResponse.json(
      { ok: true as const, order: updated },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to update order.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { orderId } = await context.params;
    const deleted = await permanentlyDeleteAdminOrder(
      decodeURIComponent(orderId)
    );

    return NextResponse.json(
      { ok: true as const, ...deleted },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to permanently delete order.");
  }
}
