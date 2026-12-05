import "server-only";

export type SupabaseEnv = {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
};

export type PublicBlobStoreEnv = {
  BLOB_STORE_ID: string;
};

export type PaymentSlipBlobStoreEnv = {
  PAYMENT_SLIP_BLOB_STORE_ID: string;
};

export type AdminAuthEnv = {
  ADMIN_PASSWORD_HASH: string;
  ADMIN_SESSION_SECRET: string;
};

const MIN_ADMIN_SESSION_SECRET_LENGTH = 32;

function readEnvValue(key: string): string {
  return process.env[key]?.trim() ?? "";
}

function assertValidHttpUrl(key: string, value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Invalid URL in server environment variable: ${key}`);
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`Unsupported URL protocol in server environment variable: ${key}`);
  }

  return value;
}

/**
 * Lazy server-only validation for Supabase credentials.
 * Never invoked at build time; fails closed at runtime if unconfigured.
 */
export function getSupabaseEnv(): SupabaseEnv {
  const url = readEnvValue("SUPABASE_URL");
  const serviceRoleKey = readEnvValue("SUPABASE_SERVICE_ROLE_KEY");
  const missing: string[] = [];

  if (!url) missing.push("SUPABASE_URL");
  if (!serviceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");

  if (missing.length > 0) {
    throw new Error(
      `Missing required server environment variables: ${missing.join(", ")}`
    );
  }

  return {
    SUPABASE_URL: assertValidHttpUrl("SUPABASE_URL", url),
    SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey
  };
}

/**
 * Public Vercel Blob store ID for catalog imagery, size charts, and payment QR.
 * Authentication uses Vercel OIDC only (never BLOB_READ_WRITE_TOKEN).
 */
export function getPublicBlobStoreEnv(): PublicBlobStoreEnv {
  const storeId = readEnvValue("BLOB_STORE_ID");

  if (!storeId) {
    throw new Error("Missing required server environment variable: BLOB_STORE_ID");
  }

  const privateStoreId = readEnvValue("PAYMENT_SLIP_BLOB_STORE_ID");
  if (privateStoreId && privateStoreId === storeId) {
    throw new Error(
      "BLOB_STORE_ID and PAYMENT_SLIP_BLOB_STORE_ID must reference distinct Blob stores."
    );
  }

  return { BLOB_STORE_ID: storeId };
}

/**
 * Private Vercel Blob store ID for customer payment slips only.
 * Authentication uses Vercel OIDC only (never BLOB_READ_WRITE_TOKEN).
 */
export function getPaymentSlipBlobStoreEnv(): PaymentSlipBlobStoreEnv {
  const storeId = readEnvValue("PAYMENT_SLIP_BLOB_STORE_ID");

  if (!storeId) {
    throw new Error(
      "Missing required server environment variable: PAYMENT_SLIP_BLOB_STORE_ID"
    );
  }

  const publicStoreId = readEnvValue("BLOB_STORE_ID");
  if (publicStoreId && publicStoreId === storeId) {
    throw new Error(
      "PAYMENT_SLIP_BLOB_STORE_ID and BLOB_STORE_ID must reference distinct Blob stores."
    );
  }

  return { PAYMENT_SLIP_BLOB_STORE_ID: storeId };
}

export function getAdminSessionSecret(): string {
  const secret = readEnvValue("ADMIN_SESSION_SECRET");

  if (secret.length < MIN_ADMIN_SESSION_SECRET_LENGTH) {
    throw new Error(
      `ADMIN_SESSION_SECRET must be at least ${MIN_ADMIN_SESSION_SECRET_LENGTH} characters.`
    );
  }

  return secret;
}

export function getAdminPasswordHash(): string {
  const hash = readEnvValue("ADMIN_PASSWORD_HASH");

  if (!hash) {
    throw new Error(
      "Missing required server environment variable: ADMIN_PASSWORD_HASH"
    );
  }

  return hash;
}

export function getAdminAuthEnv(): AdminAuthEnv {
  return {
    ADMIN_PASSWORD_HASH: getAdminPasswordHash(),
    ADMIN_SESSION_SECRET: getAdminSessionSecret()
  };
}
