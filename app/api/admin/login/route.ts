import {
  establishAdminSession,
  getAdminSession,
  isAdminPasswordConfigured,
  verifyAdminPassword
} from "@/lib/server/auth/admin-session";
import { toSafeErrorResponse } from "@/lib/server/errors";
import {
  NO_STORE_HEADERS,
  assertSameOriginRequest
} from "@/lib/server/security/request";
import {
  RATE_LIMIT_POLICIES,
  clearRequestRateLimit,
  consumeRequestRateLimit
} from "@/lib/server/services/rate-limit-service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertSameOriginRequest(request, "Unable to sign in.");

    const limitResult = await consumeRequestRateLimit(
      request,
      RATE_LIMIT_POLICIES.adminLogin
    );

    if (!limitResult.allowed) {
      return Response.json(
        {
          ok: false,
          code: "RATE_LIMITED",
          message: "Too many sign-in attempts. Please wait and try again."
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            "Retry-After": String(Math.max(1, limitResult.retryAfterSeconds))
          }
        }
      );
    }

    if (!isAdminPasswordConfigured()) {
      console.error(
        "Admin login unavailable: ADMIN_PASSWORD_HASH is missing or malformed. " +
          "Next.js expands unescaped `$` characters in .env.local; regenerate " +
          "ADMIN_PASSWORD_HASH using `npm run admin:hash-password` (base64: format)."
      );
      return Response.json(
        {
          ok: false,
          code: "CONFIGURATION_ERROR",
          message: "Staff authentication is not configured properly on the server."
        },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    let password = "";
    try {
      const body = (await request.json()) as { password?: unknown };
      password = typeof body.password === "string" ? body.password : "";
    } catch {
      // Fall through to generic invalid-password response.
    }

    const valid = await verifyAdminPassword(password);
    if (!valid) {
      return Response.json(
        {
          ok: false,
          code: "AUTHENTICATION_REQUIRED",
          message: "Invalid password."
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const session = await getAdminSession();
    await establishAdminSession(session);
    await clearRequestRateLimit(request, RATE_LIMIT_POLICIES.adminLogin.scope);

    return Response.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error) {
    return toSafeErrorResponse(error, "Unable to sign in right now.");
  }
}
