import "server-only";

import { del, get, put } from "@vercel/blob";
import type {
  DeleteCommandOptions,
  GetCommandOptions,
  PutCommandOptions
} from "@vercel/blob";
import { randomUUID } from "node:crypto";
import {
  isAcceptedImageMimeType,
  type AcceptedImageExtension,
  type AcceptedImageMimeType
} from "@/lib/media/limits";
import { getPaymentSlipBlobStoreEnv } from "@/lib/server/env";
import { StorageError } from "@/lib/server/errors";

export const PAYMENT_SLIP_BLOB_PREFIX = "payment-slips/";
export const PAYMENT_SLIP_BLOB_REFERENCE_PREFIX = "blob:v1:";

const ORDER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/;
const SLIP_BLOB_PATH_PATTERN =
  /^payment-slips\/([A-Za-z0-9][A-Za-z0-9_-]{2,63})\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

type PrivateSlipBlobAuthOptions = Pick<
  PutCommandOptions & GetCommandOptions & DeleteCommandOptions,
  "oidcToken" | "storeId"
>;

export type PaymentSlipUploadInput = {
  orderId: string;
  buffer: Buffer;
  mimeType: AcceptedImageMimeType;
  extension: AcceptedImageExtension;
};

export type StoredPaymentSlip = {
  /** Opaque reference persisted in orders.slip_file_id (never a public URL). */
  fileId: string;
};

export type StoredPaymentSlipContent = {
  buffer: Buffer;
  mimeType: AcceptedImageMimeType;
};

export type PrivatePaymentSlipStorage = {
  upload(input: PaymentSlipUploadInput): Promise<StoredPaymentSlip>;
  read(fileId: string): Promise<StoredPaymentSlipContent>;
  delete(fileId: string): Promise<void>;
};

export function buildSlipBlobPath(
  orderId: string,
  extension: AcceptedImageExtension,
  randomId = randomUUID()
): string {
  const pathname = `${PAYMENT_SLIP_BLOB_PREFIX}${orderId}/${randomId}.${extension}`;
  if (!ORDER_ID_PATTERN.test(orderId) || !SLIP_BLOB_PATH_PATTERN.test(pathname)) {
    throw new Error("Invalid payment slip storage pathname.");
  }
  return pathname;
}

export function encodeBlobSlipReference(pathname: string): string {
  if (!SLIP_BLOB_PATH_PATTERN.test(pathname)) {
    throw new Error("Invalid payment slip storage pathname.");
  }
  return `${PAYMENT_SLIP_BLOB_REFERENCE_PREFIX}${pathname}`;
}

export function decodeBlobSlipReference(fileId: string): string {
  if (!fileId.startsWith(PAYMENT_SLIP_BLOB_REFERENCE_PREFIX)) {
    throw new Error("Invalid private Blob payment slip reference.");
  }

  const pathname = fileId.slice(PAYMENT_SLIP_BLOB_REFERENCE_PREFIX.length);
  if (!SLIP_BLOB_PATH_PATTERN.test(pathname)) {
    throw new Error("Invalid private Blob payment slip reference.");
  }

  return pathname;
}

export function isBlobSlipReference(fileId: string): boolean {
  if (!fileId.startsWith(PAYMENT_SLIP_BLOB_REFERENCE_PREFIX)) {
    return false;
  }

  const pathname = fileId.slice(PAYMENT_SLIP_BLOB_REFERENCE_PREFIX.length);
  return SLIP_BLOB_PATH_PATTERN.test(pathname);
}

function resolveSlipBlobAuth(
  overrides?: PrivateSlipBlobAuthOptions
): PrivateSlipBlobAuthOptions {
  const storeId =
    overrides?.storeId?.trim() ||
    getPaymentSlipBlobStoreEnv().PAYMENT_SLIP_BLOB_STORE_ID;
  const oidcToken = overrides?.oidcToken?.trim();

  return {
    storeId,
    ...(oidcToken ? { oidcToken } : {})
  };
}

/**
 * Private Vercel Blob storage adapter for customer payment slips.
 * Uses Vercel OIDC authentication exclusively — no static tokens and no
 * legacy Google Drive fallback.
 */
export class VercelBlobPaymentSlipStorage implements PrivatePaymentSlipStorage {
  constructor(
    private readonly options: { blobAuth?: PrivateSlipBlobAuthOptions } = {}
  ) {}

  async upload(input: PaymentSlipUploadInput): Promise<StoredPaymentSlip> {
    const pathname = buildSlipBlobPath(input.orderId, input.extension);

    try {
      const blob = await put(pathname, input.buffer, {
        access: "private",
        addRandomSuffix: false,
        contentType: input.mimeType,
        cacheControlMaxAge: 60,
        ...resolveSlipBlobAuth(this.options.blobAuth)
      });

      if (blob.pathname !== pathname) {
        throw new Error("Private Blob returned an unexpected pathname.");
      }

      return { fileId: encodeBlobSlipReference(pathname) };
    } catch (error) {
      console.error("Private payment slip upload failed", {
        errorName: error instanceof Error ? error.name : "UnknownError"
      });
      throw new StorageError(
        "Unable to store payment evidence right now. Please try again.",
        error
      );
    }
  }

  async read(fileId: string): Promise<StoredPaymentSlipContent> {
    const pathname = decodeBlobSlipReference(fileId);

    try {
      const result = await get(pathname, {
        access: "private",
        ...resolveSlipBlobAuth(this.options.blobAuth)
      });

      if (
        !result ||
        result.statusCode !== 200 ||
        result.blob.pathname !== pathname
      ) {
        throw new Error("Payment slip was not found in private storage.");
      }

      if (!isAcceptedImageMimeType(result.blob.contentType)) {
        throw new Error(
          "Payment slip storage returned an unsupported content type."
        );
      }

      return {
        buffer: Buffer.from(await new Response(result.stream).arrayBuffer()),
        mimeType: result.blob.contentType
      };
    } catch (error) {
      console.error("Private payment slip read failed", {
        errorName: error instanceof Error ? error.name : "UnknownError"
      });
      throw new StorageError(
        "Unable to retrieve payment evidence from private storage.",
        error
      );
    }
  }

  async delete(fileId: string): Promise<void> {
    const pathname = decodeBlobSlipReference(fileId);

    try {
      await del(pathname, resolveSlipBlobAuth(this.options.blobAuth));
    } catch (error) {
      console.warn("Private payment slip cleanup failed", {
        errorName: error instanceof Error ? error.name : "UnknownError"
      });
      throw new StorageError(
        "Unable to remove payment evidence from private storage.",
        error
      );
    }
  }
}
