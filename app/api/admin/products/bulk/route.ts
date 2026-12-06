import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  bulkUpdateAdminProducts,
  type BulkProductAction
} from "@/lib/server/services/product-admin-service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw new ValidationError("Request body must be valid JSON.");
    }

    const collectionId =
      typeof body.collectionId === "string" ? body.collectionId : "";
    const productIds = Array.isArray(body.productIds)
      ? body.productIds.filter((id): id is string => typeof id === "string")
      : [];

    let action: BulkProductAction;
    if (body.action === "set_price") {
      action = {
        type: "set_price",
        basePriceThb: Number(body.basePriceThb)
      };
    } else if (body.action === "set_active" && typeof body.active === "boolean") {
      action = {
        type: "set_active",
        active: body.active
      };
    } else {
      throw new ValidationError(
        "Unsupported bulk action. Use 'set_price' or 'set_active'."
      );
    }

    const result = await bulkUpdateAdminProducts({
      collectionId,
      productIds,
      action
    });

    return Response.json(
      { ok: true, ...result },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to perform bulk product update.");
  }
}
