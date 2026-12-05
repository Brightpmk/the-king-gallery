import "server-only";

import { createHash } from "node:crypto";
import { AppError, ForbiddenError } from "@/lib/server/errors";

export const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0"
} as const;

export const PRIVATE_MEDIA_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow"
} as const;

/**
 * Verifies that a state-changing request originates from the same origin.
 * Checks Origin first, then Referer, then Sec-Fetch-Site. Fails closed.
 */
export function isSameOriginRequest(request: Request): boolean {
  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    return false;
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).origin === requestOrigin;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).origin === requestOrigin;
    } catch {
      return false;
    }
  }

  return request.headers.get("sec-fetch-site") === "same-origin";
}

export function assertSameOriginRequest(
  request: Request,
  message = "Cross-origin requests are not allowed."
): void {
  if (!isSameOriginRequest(request)) {
    throw new ForbiddenError(message);
  }
}

/**
 * Checks the declared Content-Length header against a strict upper bound before
 * reading the request body into memory.
 */
export function assertDeclaredContentLengthWithinLimit(
  request: Request,
  maxBytes: number,
  message = "Request payload exceeds the allowed size limit."
): void {
  const rawLength = request.headers.get("content-length");
  if (!rawLength) {
    return;
  }

  const parsed = Number(rawLength);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new AppError("Invalid Content-Length header.", {
      code: "VALIDATION_ERROR",
      status: 400,
      expose: true
    });
  }

  if (parsed > maxBytes) {
    throw new AppError(message, {
      code: "PAYLOAD_TOO_LARGE",
      status: 413,
      expose: true
    });
  }
}

/**
 * Resolves a client source identifier from trusted proxy headers in order of
 * platform reliability. Never log the raw return value — hash it with
 * `hashRateLimitSource()` before storage or diagnostics.
 */
export function getClientSourceIdentifier(request: Request): string {
  const vercelForwarded = request.headers
    .get("x-vercel-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  if (vercelForwarded) {
    return vercelForwarded;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  if (forwarded) {
    return forwarded;
  }

  return "unknown";
}

/**
 * Produces a deterministic, non-reversible bucket key for rate limiting so raw
 * IP addresses are never persisted in rate-limit tables or emitted in logs.
 */
export function hashRateLimitSource(
  source: string,
  scope: string,
  salt = process.env.ADMIN_SESSION_SECRET?.trim() ?? ""
): string {
  return createHash("sha256")
    .update(`${scope}:${salt}:${source}`)
    .digest("hex");
}
