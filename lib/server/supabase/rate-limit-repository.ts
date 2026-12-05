import "server-only";

import {
  DatabaseError,
  extractSafeDatabaseDiagnostics
} from "@/lib/server/errors";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";

export type RateLimitConsumeResult = {
  allowed: boolean;
  currentCount: number;
  limit: number;
  resetAt: string;
  retryAfterSeconds: number;
};

/**
 * Atomically increments a PostgreSQL-backed rate-limit bucket across all
 * serverless instances and opportunistically prunes expired buckets.
 */
export async function consumeRateLimitBucket(params: {
  bucketKey: string;
  scope: string;
  limit: number;
  windowSeconds: number;
}): Promise<RateLimitConsumeResult> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client.rpc("consume_rate_limit", {
    p_bucket_key: params.bucketKey,
    p_scope: params.scope,
    p_limit: params.limit,
    p_window_seconds: params.windowSeconds
  });

  if (error) {
    console.error(
      "Durable rate limit consume failed",
      extractSafeDatabaseDiagnostics(error, "consume-rate-limit")
    );
    throw new DatabaseError("Rate-limit service is temporarily unavailable.", error);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    throw new DatabaseError("Rate-limit service returned an empty response.");
  }

  return {
    allowed: Boolean(row.allowed),
    currentCount: Number(row.current_count),
    limit: Number(row.limit_count),
    resetAt: String(row.reset_at),
    retryAfterSeconds: Number(row.retry_after_seconds ?? 0)
  };
}

export async function resetRateLimitBucket(bucketKey: string): Promise<void> {
  const client = getSupabaseServiceClient();
  const { error } = await client.rpc("reset_rate_limit", {
    p_bucket_key: bucketKey
  });

  if (error) {
    console.warn(
      "Rate limit bucket reset failed",
      extractSafeDatabaseDiagnostics(error, "reset-rate-limit")
    );
  }
}

export async function cleanupExpiredRateLimitBuckets(
  batchSize = 500
): Promise<number> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client.rpc("cleanup_expired_rate_limits", {
    p_batch_size: batchSize
  });

  if (error) {
    console.warn(
      "Expired rate limit cleanup failed",
      extractSafeDatabaseDiagnostics(error, "cleanup-expired-rate-limits")
    );
    return 0;
  }

  return typeof data === "number" ? data : 0;
}
