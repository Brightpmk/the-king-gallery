import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import { reorderAdminUniversities } from "@/lib/server/services/university-admin-service";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    let body: { orderedIds?: unknown };
    try {
      body = (await request.json()) as { orderedIds?: unknown };
    } catch {
      throw new ValidationError("Request body must be valid JSON.");
    }

    if (
      !Array.isArray(body.orderedIds) ||
      !body.orderedIds.every((item): item is string => typeof item === "string")
    ) {
      throw new ValidationError("orderedIds must be an array of university IDs.");
    }

    const universities = await reorderAdminUniversities(body.orderedIds);
    return Response.json(
      { ok: true, universities },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to reorder universities.");
  }
}
