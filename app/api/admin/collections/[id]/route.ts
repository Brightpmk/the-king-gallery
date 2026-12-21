import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  deleteAdminCollection,
  updateAdminCollection
} from "@/lib/server/services/collection-admin-service";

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

    const collection = await updateAdminCollection(id, {
      ...(typeof body.name === "string" ? { name: body.name } : {}),
      ...(typeof body.slug === "string" ? { slug: body.slug } : {}),
      ...(body.description === null || typeof body.description === "string"
        ? { description: body.description }
        : {}),
      ...(body.defaultPriceThb !== undefined
        ? { defaultPriceThb: Number(body.defaultPriceThb) }
        : {}),
      ...(typeof body.active === "boolean" ? { active: body.active } : {}),
      ...(typeof body.showWhenClosed === "boolean"
        ? { showWhenClosed: body.showWhenClosed }
        : {}),
      ...(body.sizeSurcharges && typeof body.sizeSurcharges === "object"
        ? { sizeSurcharges: body.sizeSurcharges as Record<string, unknown> }
        : {}),
      ...(body.coverImageAspectRatio !== undefined
        ? { coverImageAspectRatio: body.coverImageAspectRatio }
        : {}),
      ...(body.coverImageFit !== undefined
        ? { coverImageFit: body.coverImageFit }
        : {}),
      ...(body.productImageAspectRatio !== undefined
        ? { productImageAspectRatio: body.productImageAspectRatio }
        : {}),
      ...(body.productImageFit !== undefined
        ? { productImageFit: body.productImageFit }
        : {}),
      ...(body.sizeGuide !== undefined ? { sizeGuide: body.sizeGuide } : {})
    });

    return Response.json(
      { ok: true, collection },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to update collection.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { id } = await context.params;
    const deleted = await deleteAdminCollection(id);

    return Response.json(
      { ok: true, deleted },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to delete collection.");
  }
}
