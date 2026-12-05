import { isJerseySize, type JerseySize } from "@/lib/domain/sizes";

/**
 * Jersey customization and safety ceilings per PROJECT_SPEC.md Section 4.
 *
 * - Printed name: required, English letters and digits, single ASCII spaces
 *   between words allowed, trimmed, max 15 characters, preserves casing.
 * - Printed number: required, unrestricted literal text preserving leading
 *   zeros and punctuation, rejects control characters, technical ceiling 128.
 * - Server resource ceiling: technical upper bound on jerseys per single
 *   request, distinct from optional admin business cap (`maxOrderQuantity`).
 */
export const MAX_PRINTED_NAME_LENGTH = 15;
export const MAX_PRINTED_NUMBER_LENGTH = 128;
export const SERVER_MAX_JERSEYS_PER_ORDER_CEILING = 200;

const PRINTED_NAME_PATTERN = /^[A-Za-z0-9]+( [A-Za-z0-9]+)*$/;
const ASCII_CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/;

export type FieldValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; message: string };

export type JerseyCustomizationInput = {
  size: string;
  printedName: string;
  printedNumber: string;
};

export type ValidatedJerseyCustomization = {
  size: JerseySize;
  printedName: string;
  printedNumber: string;
};

export type JerseyCustomizationValidationResult =
  | { ok: true; value: ValidatedJerseyCustomization }
  | { ok: false; fieldErrors: Partial<Record<"size" | "printedName" | "printedNumber", string>> };

export function validatePrintedName(raw: string): FieldValidationResult<string> {
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return {
      ok: false,
      message: "กรุณาระบุชื่อที่ต้องการสกรีนบนเสื้อ"
    };
  }

  if (trimmed.length > MAX_PRINTED_NAME_LENGTH) {
    return {
      ok: false,
      message: `ชื่อสกรีนต้องไม่เกิน ${MAX_PRINTED_NAME_LENGTH} ตัวอักษร`
    };
  }

  if (!PRINTED_NAME_PATTERN.test(trimmed)) {
    return {
      ok: false,
      message:
        "ชื่อสกรีนต้องเป็นตัวอักษรภาษาอังกฤษหรือตัวเลขเท่านั้น (เว้นวรรคระหว่างคำได้ 1 ช่อง)"
    };
  }

  return { ok: true, value: trimmed };
}

/**
 * Validates printed number as unrestricted literal text (preserving leading
 * zeroes and punctuation). Never converts to Number or restricts to digits.
 */
export function validatePrintedNumber(raw: string): FieldValidationResult<string> {
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return {
      ok: false,
      message: "กรุณาระบุหมายเลขที่ต้องการสกรีนบนเสื้อ"
    };
  }

  if (trimmed.length > MAX_PRINTED_NUMBER_LENGTH) {
    return {
      ok: false,
      message: `ข้อความหมายเลขสกรีนต้องไม่เกิน ${MAX_PRINTED_NUMBER_LENGTH} ตัวอักษร`
    };
  }

  if (ASCII_CONTROL_CHAR_PATTERN.test(trimmed)) {
    return {
      ok: false,
      message: "หมายเลขสกรีนมีอักขระควบคุมที่ไม่อนุญาต"
    };
  }

  return { ok: true, value: trimmed };
}

export function validateJerseyCustomization(
  input: JerseyCustomizationInput,
  availableSizes: readonly JerseySize[]
): JerseyCustomizationValidationResult {
  const fieldErrors: Partial<Record<"size" | "printedName" | "printedNumber", string>> = {};

  const normalizedSize = input.size.trim();
  const validSize =
    isJerseySize(normalizedSize) && availableSizes.includes(normalizedSize)
      ? normalizedSize
      : null;

  if (!validSize) {
    fieldErrors.size = "ไซส์ที่เลือกไม่เปิดจำหน่ายสำหรับสินค้านี้";
  }

  const nameResult = validatePrintedName(input.printedName);
  if (!nameResult.ok) {
    fieldErrors.printedName = nameResult.message;
  }

  const numberResult = validatePrintedNumber(input.printedNumber);
  if (!numberResult.ok) {
    fieldErrors.printedNumber = numberResult.message;
  }

  if (
    !validSize ||
    !nameResult.ok ||
    !numberResult.ok ||
    Object.keys(fieldErrors).length > 0
  ) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    value: {
      size: validSize,
      printedName: nameResult.value,
      printedNumber: numberResult.value
    }
  };
}
