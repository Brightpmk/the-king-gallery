import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  createAdminProduct,
  listAdminProductsForCollection
} from "@/lib/server/services/product-admin-service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdminSession();
    const url = new URL(request.url);
    const collectionId = url.searchParams.get("collectionId")?.trim() ?? "";
    if (!collectionId) {
      throw new ValidationError("collectionId query parameter is required.");
    }

    const products = await listAdminProductsForCollection(collectionId);
    return Response.json(
      { ok: true, products },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to load products.");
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

    const availableSizes = Array.isArray(body.availableSizes)
      ? body.availableSizes.filter((s): s is string => typeof s === "string")
      : [];

    const product = await createAdminProduct({
      collectionId:
        typeof body.collectionId === "string" ? body.collectionId : "",
      productId: typeof body.productId === "string" ? body.productId : "",
      name: typeof body.name === "string" ? body.name : "",
      color: typeof body.color === "string" ? body.color : "",
      description:
        typeof body.description === "string" ? body.description : null,
      basePriceThb: Number(body.basePriceThb),
      availableSizes,
      active: typeof body.active === "boolean" ? body.active : false
    });

    return Response.json(
      { ok: true, product },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to create product.");
  }
}
