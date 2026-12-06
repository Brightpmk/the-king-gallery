import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import { reorderAdminCollections } from "@/lib/server/services/collection-admin-service";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    let body: { universityId?: unknown; orderedIds?: unknown };
    try {
      body = (await request.json()) as {
        universityId?: unknown;
        orderedIds?: unknown;
      };
    } catch {
      throw new ValidationError("Request body must be valid JSON.");
    }

    if (typeof body.universityId !== "string" || !body.universityId.trim()) {
      throw new ValidationError("universityId is required.");
    }

    if (
      !Array.isArray(body.orderedIds) ||
      !body.orderedIds.every((item): item is string => typeof item === "string")
    ) {
      throw new ValidationError("orderedIds must be an array of collection IDs.");
    }

    const collections = await reorderAdminCollections(
      body.universityId,
      body.orderedIds
    );
    return Response.json(
      { ok: true, collections },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to reorder collections.");
  }
}
