import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import { reorderProductGallery } from "@/lib/server/services/product-admin-service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PUT(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { id } = await context.params;
    let body: { orderedImageUrls?: unknown };
    try {
      body = (await request.json()) as { orderedImageUrls?: unknown };
    } catch {
      throw new ValidationError("Request body must be valid JSON.");
    }

    if (
      !Array.isArray(body.orderedImageUrls) ||
      !body.orderedImageUrls.every(
        (item): item is string => typeof item === "string"
      )
    ) {
      throw new ValidationError(
        "orderedImageUrls must be an array of image URLs."
      );
    }

    const product = await reorderProductGallery({
      productUuid: id,
      orderedImageUrls: body.orderedImageUrls
    });

    return Response.json(
      { ok: true, product },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to reorder product gallery.");
  }
}
