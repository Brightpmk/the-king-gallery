import "server-only";

import sharp from "sharp";
import type { Metadata, OutputInfo } from "sharp";
import {
  isAcceptedImageMimeType,
  MAX_IMAGE_DIMENSION_PX,
  MAX_IMAGE_PIXEL_COUNT,
  MAX_PAYMENT_SLIP_BYTES,
  MAX_PUBLIC_IMAGE_BYTES,
  type AcceptedImageExtension,
  type AcceptedImageMimeType
} from "@/lib/media/limits";
import { ValidationError } from "@/lib/server/errors";

export const CATALOG_IMAGE_MAX_EDGE_PX = 1600;
export const CATALOG_IMAGE_INITIAL_QUALITY = 82;
export const CATALOG_IMAGE_TARGET_BYTES = 1_000_000;

const CATALOG_WEBP_QUALITY_STEPS = [CATALOG_IMAGE_INITIAL_QUALITY, 74, 66] as const;

export type DetectedImageSignature = {
  mimeType: AcceptedImageMimeType;
  extension: AcceptedImageExtension;
};

export type ValidatedImageUpload = {
  buffer: Buffer;
  mimeType: AcceptedImageMimeType;
  extension: AcceptedImageExtension;
  width: number;
  height: number;
  bytes: number;
};

export type OptimizedCatalogImage = {
  buffer: Buffer;
  mimeType: "image/webp";
  extension: "webp";
  width: number;
  height: number;
  bytes: number;
  sourceBytes: number;
  sourceWidth: number;
  sourceHeight: number;
};

export type PaymentSlipValidationResult =
  | { ok: true; slip: ValidatedImageUpload }
  | { ok: false; message: string };

/**
 * Inspects file magic bytes to verify actual image format independently of
 * client-supplied MIME types or file extensions.
 */
export function detectImageSignature(
  buffer: Buffer
): DetectedImageSignature | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: "image/png", extension: "png" };
  }

  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp" };
  }

  return null;
}

function expectedSharpFormat(extension: AcceptedImageExtension): string {
  return extension === "jpg" ? "jpeg" : extension;
}

async function decodeAndVerifyImageDimensions(
  buffer: Buffer,
  expectedExtension: AcceptedImageExtension
): Promise<{ width: number; height: number }> {
  const metadata: Metadata = await sharp(buffer, {
    failOn: "error",
    limitInputPixels: MAX_IMAGE_PIXEL_COUNT
  }).metadata();

  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;

  if (
    metadata.format !== expectedSharpFormat(expectedExtension) ||
    width <= 0 ||
    height <= 0 ||
    width > MAX_IMAGE_DIMENSION_PX ||
    height > MAX_IMAGE_DIMENSION_PX ||
    width * height > MAX_IMAGE_PIXEL_COUNT
  ) {
    throw new Error("Image failed metadata and dimension bounds verification.");
  }

  return { width, height };
}

/**
 * Validates customer payment evidence (JPEG/PNG/WebP up to 4 MiB).
 * Performs magic-byte verification and strict Sharp decode checks without
 * applying lossy compression that could degrade payment slip legibility.
 */
export async function validatePaymentSlipUpload(
  file: File | null
): Promise<PaymentSlipValidationResult> {
  if (!file) {
    return { ok: false, message: "กรุณาอัปโหลดสลิปการชำระเงิน" };
  }

  if (file.size <= 0) {
    return { ok: false, message: "ไฟล์สลิปว่างเปล่า กรุณาเลือกรูปภาพใหม่" };
  }

  if (file.size > MAX_PAYMENT_SLIP_BYTES) {
    return {
      ok: false,
      message: "ไฟล์มีขนาดใหญ่เกินไป กรุณาใช้รูปภาพขนาดไม่เกิน 4 MB"
    };
  }

  if (!isAcceptedImageMimeType(file.type)) {
    return {
      ok: false,
      message: "ไฟล์ไม่รองรับ กรุณาอัปโหลดรูปภาพนามสกุล JPG, PNG หรือ WEBP"
    };
  }

  return validatePaymentSlipBytes(Buffer.from(await file.arrayBuffer()), file.type);
}

export async function validatePaymentSlipBytes(
  buffer: Buffer,
  mimeType: AcceptedImageMimeType
): Promise<PaymentSlipValidationResult> {
  const detected = detectImageSignature(buffer);

  if (!detected || detected.mimeType !== mimeType || buffer.byteLength > MAX_PAYMENT_SLIP_BYTES) {
    return {
      ok: false,
      message: "ไม่สามารถตรวจสอบไฟล์สลิปนี้ได้ กรุณาเลือกรูปภาพใหม่"
    };
  }

  try {
    const { width, height } = await decodeAndVerifyImageDimensions(
      buffer,
      detected.extension
    );

    return {
      ok: true,
      slip: {
        buffer,
        mimeType: detected.mimeType,
        extension: detected.extension,
        width,
        height,
        bytes: buffer.byteLength
      }
    };
  } catch {
    return {
      ok: false,
      message: "ไม่สามารถตรวจสอบไฟล์สลิปนี้ได้ กรุณาเลือกรูปภาพใหม่"
    };
  }
}

/**
 * Validates an uploaded public asset (e.g., merchant payment QR or size chart)
 * while preserving original pixels for crisp text legibility and QR scanning.
 */
export async function validateLosslessAssetUpload(
  file: File | null,
  fieldName = "image"
): Promise<ValidatedImageUpload> {
  if (!file) {
    throw new ValidationError("Select an image file to upload.", {
      [fieldName]: "Select an image file to upload."
    });
  }

  if (file.size <= 0) {
    throw new ValidationError("The uploaded image file is empty.", {
      [fieldName]: "The uploaded image file is empty."
    });
  }

  if (file.size > MAX_PUBLIC_IMAGE_BYTES) {
    throw new ValidationError(
      "The image exceeds the 4.4 MB upload limit. Resize it before uploading.",
      {
        [fieldName]:
          "The image exceeds the 4.4 MB upload limit. Resize it before uploading."
      }
    );
  }

  if (!isAcceptedImageMimeType(file.type)) {
    throw new ValidationError("Choose a JPEG, PNG, or WEBP image.", {
      [fieldName]: "Choose a JPEG, PNG, or WEBP image."
    });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = detectImageSignature(buffer);

  if (!detected || detected.mimeType !== file.type) {
    throw new ValidationError(
      "The file is not a valid JPEG, PNG, or WEBP image.",
      { [fieldName]: "The file is not a valid JPEG, PNG, or WEBP image." }
    );
  }

  try {
    const { width, height } = await decodeAndVerifyImageDimensions(
      buffer,
      detected.extension
    );

    return {
      buffer,
      mimeType: detected.mimeType,
      extension: detected.extension,
      width,
      height,
      bytes: buffer.byteLength
    };
  } catch {
    throw new ValidationError(
      "The image could not be decoded safely. Please choose another file.",
      {
        [fieldName]:
          "The image could not be decoded safely. Please choose another file."
      }
    );
  }
}

/**
 * Validates and re-encodes catalog photography (product gallery, university
 * and collection covers) into EXIF-stripped storefront WebP capped at 1600px
 * on the long edge without upscaling.
 */
export async function optimizeCatalogImage(
  file: File | null,
  fieldName = "image"
): Promise<OptimizedCatalogImage> {
  const validated = await validateLosslessAssetUpload(file, fieldName);

  let best: { buffer: Buffer; width: number; height: number } | null = null;

  for (const quality of CATALOG_WEBP_QUALITY_STEPS) {
    let encoded: { data: Buffer; info: OutputInfo };

    try {
      encoded = await sharp(validated.buffer, {
        failOn: "error",
        limitInputPixels: MAX_IMAGE_PIXEL_COUNT
      })
        // Bake EXIF orientation into pixels while stripping EXIF/GPS metadata.
        .rotate()
        .resize({
          width: CATALOG_IMAGE_MAX_EDGE_PX,
          height: CATALOG_IMAGE_MAX_EDGE_PX,
          fit: "inside",
          withoutEnlargement: true
        })
        .webp({ quality, effort: 4 })
        .toBuffer({ resolveWithObject: true });
    } catch {
      throw new ValidationError(
        "The image could not be processed. Please try another file.",
        {
          [fieldName]:
            "The image could not be processed. Please try another file."
        }
      );
    }

    best = {
      buffer: encoded.data,
      width: encoded.info.width,
      height: encoded.info.height
    };

    if (encoded.data.byteLength <= CATALOG_IMAGE_TARGET_BYTES) {
      break;
    }
  }

  if (!best) {
    throw new ValidationError(
      "The image could not be processed. Please try another file.",
      {
        [fieldName]:
          "The image could not be processed. Please try another file."
      }
    );
  }

  return {
    buffer: best.buffer,
    mimeType: "image/webp",
    extension: "webp",
    width: best.width,
    height: best.height,
    bytes: best.buffer.byteLength,
    sourceBytes: validated.bytes,
    sourceWidth: validated.width,
    sourceHeight: validated.height
  };
}
