import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  createAdminUniversity,
  listAdminUniversities
} from "@/lib/server/services/university-admin-service";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdminSession();
    const universities = await listAdminUniversities();
    return Response.json(
      { ok: true, universities },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to load universities.");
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

    const university = await createAdminUniversity({
      nameTh: typeof body.nameTh === "string" ? body.nameTh : "",
      nameEn: typeof body.nameEn === "string" ? body.nameEn : "",
      slug: typeof body.slug === "string" ? body.slug : "",
      active: typeof body.active === "boolean" ? body.active : true
    });

    return Response.json(
      { ok: true, university },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to create university.");
  }
}
