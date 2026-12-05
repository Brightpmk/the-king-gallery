/**
 * Shared media upload limits and MIME allowlists used by both browser and
 * server modules. Kept outside `lib/server/` so Client Components can enforce
 * identical constraints before uploading.
 */

export const ACCEPTED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp"
] as const;

export type AcceptedImageMimeType = (typeof ACCEPTED_IMAGE_MIME_TYPES)[number];

export type AcceptedImageExtension = "jpg" | "png" | "webp";

/**
 * Vercel Serverless Functions reject request bodies above 4.5 MB with a
 * platform-level 413 before application code executes.
 */
export const VERCEL_FUNCTION_BODY_LIMIT_BYTES = 4_500_000;

/**
 * Maximum request payload for admin catalog media uploads (product gallery,
 * university/collection artwork, size charts, payment QR).
 */
export const MAX_PUBLIC_IMAGE_BYTES = 4_400_000;

/**
 * Design ceiling for customer payment slip uploads (4 MiB), leaving headroom
 * for bounded multipart order JSON and form overhead within Vercel's body cap.
 */
export const MAX_PAYMENT_SLIP_BYTES = 4 * 1024 * 1024;

/**
 * Safety bounds against malformed or decompression-bomb images when decoding
 * with Sharp on the server.
 */
export const MAX_IMAGE_DIMENSION_PX = 10_000;
export const MAX_IMAGE_PIXEL_COUNT = 40_000_000;

const acceptedMimeSet = new Set<string>(ACCEPTED_IMAGE_MIME_TYPES);

export function isAcceptedImageMimeType(
  value: string
): value is AcceptedImageMimeType {
  return acceptedMimeSet.has(value);
}

export type ClientFileValidationResult =
  | { ok: true }
  | { ok: false; message: string };

export function validatePaymentSlipClientFile(
  file: Pick<File, "size" | "type">
): ClientFileValidationResult {
  if (!isAcceptedImageMimeType(file.type)) {
    return {
      ok: false,
      message: "ไฟล์ไม่รองรับ กรุณาอัปโหลดรูปภาพนามสกุล JPG, PNG หรือ WEBP"
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      message: "ไฟล์สลิปว่างเปล่า กรุณาเลือกรูปภาพใหม่"
    };
  }

  if (file.size > MAX_PAYMENT_SLIP_BYTES) {
    return {
      ok: false,
      message: "ไฟล์มีขนาดใหญ่เกินไป กรุณาใช้รูปภาพขนาดไม่เกิน 4 MB"
    };
  }

  return { ok: true };
}

export function validatePublicImageClientFile(
  file: Pick<File, "size" | "type">
): ClientFileValidationResult {
  if (!isAcceptedImageMimeType(file.type)) {
    return {
      ok: false,
      message: "Choose a JPEG, PNG, or WEBP image."
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      message: "The selected image file is empty."
    };
  }

  if (file.size > MAX_PUBLIC_IMAGE_BYTES) {
    return {
      ok: false,
      message: "The image exceeds the 4.4 MB upload limit. Resize it before uploading."
    };
  }

  return { ok: true };
}
