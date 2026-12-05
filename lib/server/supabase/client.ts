import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/server/env";

let cachedSupabaseServiceClient: SupabaseClient | null = null;

/**
 * Returns the shared server-only Supabase client authenticated with the
 * service role key. Browser/anon access is never used for application tables.
 *
 * Credentials are resolved lazily at runtime so Next.js builds succeed without
 * production secrets, while runtime database calls fail closed if unconfigured.
 */
export function getSupabaseServiceClient(): SupabaseClient {
  if (cachedSupabaseServiceClient) {
    return cachedSupabaseServiceClient;
  }

  const env = getSupabaseEnv();

  cachedSupabaseServiceClient = createClient(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      },
      global: {
        headers: {
          "X-Client-Info": "the-king-gallery-runtime"
        }
      }
    }
  );

  return cachedSupabaseServiceClient;
}
