import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  createAdminCollection,
  listAdminCollectionsForUniversity
} from "@/lib/server/services/collection-admin-service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdminSession();
    const url = new URL(request.url);
    const universityId = url.searchParams.get("universityId")?.trim() ?? "";
    if (!universityId) {
      throw new ValidationError("universityId query parameter is required.");
    }

    const collections = await listAdminCollectionsForUniversity(universityId);
    return Response.json(
      { ok: true, collections },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to load collections.");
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

    const collection = await createAdminCollection({
      universityId:
        typeof body.universityId === "string" ? body.universityId : "",
      name: typeof body.name === "string" ? body.name : "",
      slug: typeof body.slug === "string" ? body.slug : "",
      description:
        typeof body.description === "string" ? body.description : null,
      defaultPriceThb: Number(body.defaultPriceThb),
      active: typeof body.active === "boolean" ? body.active : false,
      showWhenClosed:
        typeof body.showWhenClosed === "boolean" ? body.showWhenClosed : false,
      sizeSurcharges:
        body.sizeSurcharges && typeof body.sizeSurcharges === "object"
          ? (body.sizeSurcharges as Record<string, unknown>)
          : undefined,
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
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to create collection.");
  }
}
