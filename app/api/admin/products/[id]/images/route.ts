import { VERCEL_FUNCTION_BODY_LIMIT_BYTES } from "@/lib/media/limits";
import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertDeclaredContentLengthWithinLimit,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import { uploadProductGalleryImages } from "@/lib/server/services/product-admin-service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();
    assertDeclaredContentLengthWithinLimit(
      request,
      VERCEL_FUNCTION_BODY_LIMIT_BYTES,
      "The uploaded image payload exceeds the 4.5 MB request limit."
    );

    const { id } = await context.params;
    const formData = await request.formData();
    const files: File[] = [];

    for (const entry of formData.getAll("files")) {
      if (entry instanceof File) {
        files.push(entry);
      }
    }
    const singleFile = formData.get("file");
    if (files.length === 0 && singleFile instanceof File) {
      files.push(singleFile);
    }

    const product = await uploadProductGalleryImages({
      productUuid: id,
      files
    });

    return Response.json(
      { ok: true, product },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to upload product images.");
  }
}
