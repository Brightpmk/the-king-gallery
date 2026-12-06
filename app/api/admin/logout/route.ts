import { destroyAdminSession } from "@/lib/server/auth/admin-session";
import { toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertSameOriginRequest(request, "Cross-origin logout request rejected.");

    try {
      await destroyAdminSession();
    } catch {
      // Missing or invalid session is already signed out.
    }

    return Response.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to sign out right now.");
  }
}
