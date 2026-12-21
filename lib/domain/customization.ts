import { isJerseySize, type JerseySize } from "@/lib/domain/sizes";

/**
 * Jersey customization and safety ceilings.
 *
 * - Printed name: required, English letters (A–Z, a–z) and single ASCII spaces
 *   between words only, trimmed, max 15 characters, preserves casing.
 *   Rejects numbers, special characters, and non-English characters.
 * - Printed number: required, 1–3 ASCII digits (0–9) only, stored as literal
 *   string preserving leading zeros (e.g. "007", "07", "00").
 * - Server resource ceiling: technical upper bound on jerseys per single
 *   request, distinct from optional admin business cap (`maxOrderQuantity`).
 */
export const MAX_PRINTED_NAME_LENGTH = 15;
export const MAX_PRINTED_NUMBER_LENGTH = 3;
export const SERVER_MAX_JERSEYS_PER_ORDER_CEILING = 200;

const PRINTED_NAME_PATTERN = /^[A-Za-z]+( [A-Za-z]+)*$/;
const PRINTED_NUMBER_DIGITS_ONLY_PATTERN = /^[0-9]+$/;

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
        "ชื่อสกรีนต้องเป็นตัวอักษรภาษาอังกฤษ (A–Z) เท่านั้น เว้นวรรคระหว่างคำได้ 1 ช่อง ห้ามใส่ตัวเลขหรืออักขระพิเศษ"
    };
  }

  return { ok: true, value: trimmed };
}

/**
 * Validates printed number as 1–3 ASCII digits (0–9) stored as literal text,
 * strictly preserving leading zeros (e.g. "007", "07", "00").
 */
export function validatePrintedNumber(raw: string): FieldValidationResult<string> {
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return {
      ok: false,
      message: "กรุณาระบุหมายเลขที่ต้องการสกรีนบนเสื้อ"
    };
  }

  if (!PRINTED_NUMBER_DIGITS_ONLY_PATTERN.test(trimmed)) {
    return {
      ok: false,
      message:
        "หมายเลขสกรีนต้องเป็นตัวเลข 0–9 เท่านั้น ห้ามใส่ตัวอักษรหรืออักขระพิเศษ"
    };
  }

  if (trimmed.length > MAX_PRINTED_NUMBER_LENGTH) {
    return {
      ok: false,
      message: `หมายเลขสกรีนต้องเป็นตัวเลข 1–${MAX_PRINTED_NUMBER_LENGTH} หลักเท่านั้น`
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
