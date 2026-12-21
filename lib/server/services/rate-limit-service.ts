import "server-only";

import { RateLimitError } from "@/lib/server/errors";
import {
  getClientSourceIdentifier,
  hashRateLimitSource
} from "@/lib/server/security/request";
import {
  consumeRateLimitBucket,
  resetRateLimitBucket,
  type RateLimitConsumeResult
} from "@/lib/server/supabase/rate-limit-repository";

export type RateLimitPolicy = {
  scope: "admin_login" | "public_tracking" | "checkout_submit" | "checkout_slip_upload";
  limit: number;
  windowSeconds: number;
};

/**
 * Baseline durable rate-limit policies per ARCHITECTURE.md Section 8:
 * - Admin login: 5 failed attempts per source / 15 minutes
 * - Public tracking: 20 lookups per source / 1 minute
 * - Checkout submission: 10 attempts per source / 5 minutes
 */
export const RATE_LIMIT_POLICIES = {
  adminLogin: {
    scope: "admin_login",
    limit: 5,
    windowSeconds: 15 * 60
  },
  publicTracking: {
    scope: "public_tracking",
    limit: 20,
    windowSeconds: 60
  },
  checkoutSubmit: {
    scope: "checkout_submit",
    limit: 10,
    windowSeconds: 5 * 60
  },
  checkoutSlipUpload: {
    scope: "checkout_slip_upload",
    limit: 10,
    windowSeconds: 5 * 60
  }
} as const satisfies Record<string, RateLimitPolicy>;

export function buildRateLimitBucketKey(
  request: Request,
  scope: RateLimitPolicy["scope"]
): string {
  const rawSource = getClientSourceIdentifier(request);
  const digest = hashRateLimitSource(rawSource, scope);
  return `${scope}:${digest}`;
}

/**
 * Consumes one request token from the durable PostgreSQL rate-limit bucket for
 * the caller's hashed source identifier.
 */
export async function consumeRequestRateLimit(
  request: Request,
  policy: RateLimitPolicy
): Promise<RateLimitConsumeResult> {
  const bucketKey = buildRateLimitBucketKey(request, policy.scope);
  return consumeRateLimitBucket({
    bucketKey,
    scope: policy.scope,
    limit: policy.limit,
    windowSeconds: policy.windowSeconds
  });
}

/**
 * Consumes a durable rate-limit token and throws HTTP 429 RateLimitError when
 * the caller exceeds the configured window limit.
 */
export async function enforceRequestRateLimit(
  request: Request,
  policy: RateLimitPolicy,
  message = "Too many requests. Please try again later."
): Promise<RateLimitConsumeResult> {
  const result = await consumeRequestRateLimit(request, policy);
  if (!result.allowed) {
    throw new RateLimitError(message, Math.max(1, result.retryAfterSeconds));
  }
  return result;
}

/**
 * Clears a rate-limit bucket (for example, resetting failed login attempts
 * after a verified staff sign-in).
 */
export async function clearRequestRateLimit(
  request: Request,
  scope: RateLimitPolicy["scope"]
): Promise<void> {
  const bucketKey = buildRateLimitBucketKey(request, scope);
  await resetRateLimitBucket(bucketKey);
}
