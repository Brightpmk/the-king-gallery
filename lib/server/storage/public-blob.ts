import "server-only";

import { del, put } from "@vercel/blob";
import type { DeleteCommandOptions, PutCommandOptions } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import type {
  AcceptedImageExtension,
  AcceptedImageMimeType
} from "@/lib/media/limits";
import { getPublicBlobStoreEnv } from "@/lib/server/env";
import { StorageError, ValidationError } from "@/lib/server/errors";

/**
 * Managed path namespaces inside the dedicated public Vercel Blob store.
 * Every public asset written by The King-Gallery lives under one of these
 * prefixes with a non-guessable UUID filename and zero customer PII.
 */
export const PUBLIC_MEDIA_NAMESPACES = [
  "products",
  "universities",
  "campaigns",
  "collections",
  "size-charts",
  "payment-qr"
] as const;

export type PublicMediaNamespace = (typeof PUBLIC_MEDIA_NAMESPACES)[number];

const SCOPE_SEGMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

type PublicBlobAuthOptions = Pick<PutCommandOptions, "oidcToken" | "storeId">;

export type PublicMediaUploadInput = {
  namespace: PublicMediaNamespace;
  scopeId?: string;
  buffer: Buffer;
  mimeType: AcceptedImageMimeType;
  extension: AcceptedImageExtension;
};

export type PublicMediaCleanupResult =
  | { status: "deleted" }
  | { status: "skipped"; reason: "empty-url" | "unmanaged-url" }
  | { status: "failed" };

function resolvePublicBlobAuth(
  overrides?: PublicBlobAuthOptions
): PublicBlobAuthOptions {
  const storeId =
    overrides?.storeId?.trim() || getPublicBlobStoreEnv().BLOB_STORE_ID;
  const oidcToken = overrides?.oidcToken?.trim();

  return {
    storeId,
    ...(oidcToken ? { oidcToken } : {})
  };
}

export function buildPublicMediaPathname(
  namespace: PublicMediaNamespace,
  extension: AcceptedImageExtension,
  scopeId?: string,
  randomId = randomUUID()
): string {
  const segments: string[] = [namespace];

  if (scopeId !== undefined) {
    const trimmed = scopeId.trim();
    if (!SCOPE_SEGMENT_PATTERN.test(trimmed)) {
      throw new ValidationError("Invalid media storage scope identifier.");
    }
    segments.push(trimmed);
  }

  segments.push(`${randomId}.${extension}`);
  return segments.join("/");
}

/**
 * Uploads validated public catalog/storefront media to the dedicated public
 * Vercel Blob store using Vercel OIDC authentication.
 */
export async function uploadPublicMediaBuffer(
  input: PublicMediaUploadInput,
  options: { blobAuth?: PublicBlobAuthOptions } = {}
): Promise<{ url: string; pathname: string }> {
  const pathname = buildPublicMediaPathname(
    input.namespace,
    input.extension,
    input.scopeId
  );
  const blobAuth = resolvePublicBlobAuth(options.blobAuth);

  try {
    const blob = await put(pathname, input.buffer, {
      access: "public",
      addRandomSuffix: false,
      contentType: input.mimeType,
      ...blobAuth
    });

    return {
      url: blob.url,
      pathname: blob.pathname
    };
  } catch (error) {
    console.error("Public media upload failed", {
      namespace: input.namespace,
      errorName: error instanceof Error ? error.name : "UnknownError"
    });
    throw new StorageError(
      "The media file could not be uploaded to public storage.",
      error
    );
  }
}

/**
 * Returns true only for HTTPS Vercel Blob URLs under a managed King-Gallery
 * public namespace. Relative paths, bundled assets, and external hosts return
 * false so cleanup can never target unmanaged assets.
 */
export function isManagedPublicBlobUrl(value: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") {
    return false;
  }

  const isPublicVercelBlobHost =
    parsed.hostname.endsWith(".public.blob.vercel-storage.com");

  if (!isPublicVercelBlobHost) {
    return false;
  }

  const normalizedPath = parsed.pathname.replace(/^\/+/, "");
  if (
    normalizedPath.includes("..") ||
    normalizedPath.includes("\\")
  ) {
    return false;
  }
  return PUBLIC_MEDIA_NAMESPACES.some((namespace) =>
    normalizedPath.startsWith(`${namespace}/`)
  );
}

/**
 * Best-effort post-commit cleanup for managed public media. Never throws so
 * already-committed database changes are not rolled back by transient cleanup
 * errors. Callers must ensure the asset is no longer referenced before calling.
 */
export async function deletePublicMediaBestEffort(
  url: string,
  options: {
    blobAuth?: Pick<DeleteCommandOptions, "oidcToken" | "storeId">;
  } = {}
): Promise<PublicMediaCleanupResult> {
  const trimmed = url.trim();
  if (!trimmed) {
    return { status: "skipped", reason: "empty-url" };
  }

  if (!isManagedPublicBlobUrl(trimmed)) {
    return { status: "skipped", reason: "unmanaged-url" };
  }

  try {
    await del(trimmed, resolvePublicBlobAuth(options.blobAuth));
    return { status: "deleted" };
  } catch (error) {
    console.warn("Public media cleanup failed", {
      errorName: error instanceof Error ? error.name : "UnknownError"
    });
    return { status: "failed" };
  }
}
