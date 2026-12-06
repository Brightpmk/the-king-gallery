import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  deleteAdminProduct,
  updateAdminProduct
} from "@/lib/server/services/product-admin-service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { id } = await context.params;
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw new ValidationError("Request body must be valid JSON.");
    }

    const product = await updateAdminProduct(id, {
      ...(typeof body.name === "string" ? { name: body.name } : {}),
      ...(typeof body.color === "string" ? { color: body.color } : {}),
      ...(body.description === null || typeof body.description === "string"
        ? { description: body.description }
        : {}),
      ...(body.basePriceThb !== undefined
        ? { basePriceThb: Number(body.basePriceThb) }
        : {}),
      ...(Array.isArray(body.availableSizes)
        ? {
            availableSizes: body.availableSizes.filter(
              (s): s is string => typeof s === "string"
            )
          }
        : {}),
      ...(typeof body.active === "boolean" ? { active: body.active } : {})
    });

    return Response.json(
      { ok: true, product },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to update product.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { id } = await context.params;
    const deleted = await deleteAdminProduct(id);

    return Response.json(
      { ok: true, deleted },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to delete product.");
  }
}
