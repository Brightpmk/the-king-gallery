import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  createAdminPickupPoint,
  listAdminPickupPoints
} from "@/lib/server/services/settings-admin-service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdminSession();
    const url = new URL(request.url);
    const universityId = url.searchParams.get("universityId")?.trim() || undefined;
    const pickupPoints = await listAdminPickupPoints(universityId);
    return Response.json(
      { ok: true, pickupPoints },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to load pickup points.");
  }
}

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

    const pickupPoint = await createAdminPickupPoint({
      universityId:
        typeof body.universityId === "string" ? body.universityId : "",
      label: typeof body.label === "string" ? body.label : "",
      locationInstructions:
        typeof body.locationInstructions === "string"
          ? body.locationInstructions
          : "",
      active: typeof body.active === "boolean" ? body.active : true
    });

    return Response.json(
      { ok: true, pickupPoint },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to create pickup point.");
  }
}
