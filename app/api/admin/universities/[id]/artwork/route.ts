import { VERCEL_FUNCTION_BODY_LIMIT_BYTES } from "@/lib/media/limits";
import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { ValidationError, toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertDeclaredContentLengthWithinLimit,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  removeUniversityArtwork,
  uploadUniversityArtwork,
  type UniversityArtworkSlot
} from "@/lib/server/services/university-admin-service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseArtworkSlot(value: unknown): UniversityArtworkSlot {
  if (value === "logo" || value === "cover") {
    return value;
  }
  throw new ValidationError("Artwork slot must be 'logo' or 'cover'.");
}

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();
    assertDeclaredContentLengthWithinLimit(
      request,
      VERCEL_FUNCTION_BODY_LIMIT_BYTES,
      "The uploaded file exceeds the 4.5 MB request limit. Please resize it and try again."
    );

    const { id } = await context.params;
    const formData = await request.formData();
    const slot = parseArtworkSlot(formData.get("slot"));
    const fileEntry = formData.get("file");
    const file = fileEntry instanceof File ? fileEntry : null;

    const result = await uploadUniversityArtwork({
      universityId: id,
      slot,
      file
    });

    return Response.json(
      { ok: true, ...result },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to upload university artwork.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { id } = await context.params;
    const url = new URL(request.url);
    const slot = parseArtworkSlot(url.searchParams.get("slot"));

    const result = await removeUniversityArtwork({
      universityId: id,
      slot
    });

    return Response.json(
      { ok: true, ...result },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to remove university artwork.");
  }
}
