import { VERCEL_FUNCTION_BODY_LIMIT_BYTES } from "@/lib/media/limits";
import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertDeclaredContentLengthWithinLimit,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  deleteProductGalleryImage,
  replaceProductGalleryImage
} from "@/lib/server/services/product-admin-service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string; imageId: string }>;
};

export async function PUT(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();
    assertDeclaredContentLengthWithinLimit(
      request,
      VERCEL_FUNCTION_BODY_LIMIT_BYTES,
      "The replacement image exceeds the 4.5 MB request limit."
    );

    const { id, imageId } = await context.params;
    const formData = await request.formData();
    const fileEntry = formData.get("file");
    const file = fileEntry instanceof File ? fileEntry : null;

    const result = await replaceProductGalleryImage({
      productUuid: id,
      imageId,
      file
    });

    return Response.json(
      { ok: true, ...result },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to replace gallery image.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { id, imageId } = await context.params;
    const result = await deleteProductGalleryImage({
      productUuid: id,
      imageId
    });

    return Response.json(
      { ok: true, ...result },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to delete gallery image.");
  }
}
