import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import { reorderAdminProducts } from "@/lib/server/services/product-admin-service";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    let body: { collectionId?: unknown; orderedIds?: unknown };
    try {
      body = (await request.json()) as {
        collectionId?: unknown;
        orderedIds?: unknown;
      };
    } catch {
      throw new ValidationError("Request body must be valid JSON.");
    }

    if (typeof body.collectionId !== "string" || !body.collectionId.trim()) {
      throw new ValidationError("collectionId is required.");
    }

    if (
      !Array.isArray(body.orderedIds) ||
      !body.orderedIds.every((item): item is string => typeof item === "string")
    ) {
      throw new ValidationError("orderedIds must be an array of product IDs.");
    }

    const products = await reorderAdminProducts(
      body.collectionId,
      body.orderedIds
    );
    return Response.json(
      { ok: true, products },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to reorder products.");
  }
}
