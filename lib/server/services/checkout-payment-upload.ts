import "server-only";

import { randomUUID } from "node:crypto";
import type { AcceptedImageMimeType } from "@/lib/media/limits";
import { DatabaseError, ValidationError } from "@/lib/server/errors";
import { validatePaymentSlipBytes } from "@/lib/server/media/image-validation";
import {
  buildSlipBlobPath,
  deletePaymentSlipBatch,
  encodeBlobSlipReference,
  hasUploadedPaymentSlip,
  signPaymentSlipUpload,
  VercelBlobPaymentSlipStorage
} from "@/lib/server/storage/private-slip-blob";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";

const extensionByMime = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
} as const;

export const PAYMENT_UPLOAD_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function reservePaymentUpload(
  submissionKey: string,
  mimeType: AcceptedImageMimeType,
  bytes: number,
  retryUploadId?: string
) {
  if (retryUploadId) {
    const prior = await findPendingUpload(retryUploadId, submissionKey);
    if (prior && await hasUploadedPaymentSlip(prior.slip_file_id, mimeType, bytes)) {
      return { uploadId: retryUploadId, expiresAt: prior.expires_at, uploadUrl: null };
    }
  }

  const id = randomUUID();
  const pathname = buildSlipBlobPath("direct", extensionByMime[mimeType], id);
  const { data, error } = await getSupabaseServiceClient()
    .from("checkout_payment_uploads")
    .insert({ id, submission_key: submissionKey, slip_file_id: encodeBlobSlipReference(pathname) })
    .select("expires_at")
    .single();
  if (error || !data) {
    throw new DatabaseError("Unable to reserve a payment slip upload.", error);
  }
  return {
    uploadId: id,
    expiresAt: data.expires_at as string,
    uploadUrl: await signPaymentSlipUpload(pathname, mimeType, bytes)
  };
}

export function paymentUploadUnavailable() {
  const message = "สลิปการชำระเงินหมดอายุหรือไม่พร้อมใช้งาน กรุณาอัปโหลดอีกครั้ง";
  return new ValidationError(message, { slip: message });
}

async function findPendingUpload(uploadId: string, submissionKey: string) {
  const { data, error } = await getSupabaseServiceClient()
    .from("checkout_payment_uploads")
    .select("slip_file_id, expires_at")
    .eq("id", uploadId)
    .eq("submission_key", submissionKey)
    .eq("deleting", false)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw new DatabaseError("Unable to look up the payment slip.", error);
  return data as { slip_file_id: string; expires_at: string } | null;
}

export async function verifyPaymentUpload(uploadId: string, submissionKey: string) {
  const data = await findPendingUpload(uploadId, submissionKey);
  if (!data) throw paymentUploadUnavailable();

  const slipFileId = data.slip_file_id;
  const readStarted = performance.now();
  const image = await new VercelBlobPaymentSlipStorage().read(slipFileId, true);
  const blobReadMs = Math.round(performance.now() - readStarted);
  const validationStarted = performance.now();
  const result = await validatePaymentSlipBytes(image.buffer, image.mimeType);
  const slipValidationMs = Math.round(performance.now() - validationStarted);
  if (!result.ok) throw new ValidationError(result.message, { slip: result.message });
  return { slipFileId, blobReadMs, slipValidationMs, slipBytes: result.slip.bytes };
}

export async function cleanupExpiredPaymentUploads() {
  const client = getSupabaseServiceClient();
  const { data, error } = await client.rpc("claim_expired_checkout_payment_uploads");
  if (error) throw new DatabaseError("Unable to claim expired payment uploads.", error);
  const rows = (data ?? []) as Array<{ id: string; slip_file_id: string }>;
  if (!rows.length) return 0;

  // Deletion is idempotent. If either operation fails, the claim becomes retryable.
  await deletePaymentSlipBatch(rows.map((row) => row.slip_file_id));
  const { error: deleteError } = await client.from("checkout_payment_uploads")
    .delete().eq("deleting", true).in("id", rows.map((row) => row.id));
  if (deleteError) throw new DatabaseError("Unable to finalize payment slip cleanup.", deleteError);
  return rows.length;
}
