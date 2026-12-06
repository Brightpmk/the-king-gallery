import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  deleteAdminPickupPoint,
  updateAdminPickupPoint
} from "@/lib/server/services/settings-admin-service";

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

    const pickupPoint = await updateAdminPickupPoint(id, {
      ...(typeof body.label === "string" ? { label: body.label } : {}),
      ...(typeof body.locationInstructions === "string"
        ? { locationInstructions: body.locationInstructions }
        : {}),
      ...(typeof body.active === "boolean" ? { active: body.active } : {})
    });

    return Response.json(
      { ok: true, pickupPoint },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to update pickup point.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { id } = await context.params;
    const deleted = await deleteAdminPickupPoint(id);
    return Response.json(
      { ok: true, deleted },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to delete pickup point.");
  }
}
