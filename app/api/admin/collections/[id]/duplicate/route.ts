import { requireAdminSession } from "@/lib/server/auth/admin-session";
import { toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import { duplicateAdminCollectionSettings } from "@/lib/server/services/collection-admin-service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOriginRequest(request);
    await requireAdminSession();

    const { id } = await context.params;
    const collection = await duplicateAdminCollectionSettings(id);

    return Response.json(
      { ok: true, collection },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to duplicate collection settings.");
  }
}
