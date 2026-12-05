import { BRAND } from "@/lib/domain/brand";
import type { DeliveryMethod } from "@/lib/domain/pricing";
import type { JerseySize } from "@/lib/domain/sizes";

export const PAYMENT_STATUSES = [
  "pending",
  "verified",
  "review_required",
  "rejected"
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const FULFILLMENT_STATUSES = [
  "new",
  "in_production",
  "ready_for_fulfillment",
  "shipped",
  "ready_for_pickup",
  "completed",
  "cancelled"
] as const;

export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number];

export const SUBMISSION_KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

export type OrderJerseyRequestItem = {
  productId: string;
  size: string;
  printedName: string;
  printedNumber: string;
};

export type OrderSubmissionDraft = {
  submissionKey: string;
  universitySlug: string;
  fullName: string;
  phone: string;
  instagram?: string | null;
  deliveryMethod: DeliveryMethod;
  shippingAddress?: string | null;
  pickupPointId?: string | null;
  /** Bangkok local date `YYYY-MM-DD` */
  transferDate: string;
  /** Bangkok local time `HH:mm` or `HH:mm:ss` */
  transferTime: string;
  /**
   * Optional customer-reviewed quote total used strictly to detect stale
   * catalog/pricing changes before commit (never trusted as authoritative).
   */
  reviewedTotalThb?: number;
  items: OrderJerseyRequestItem[];
};

export type OrderItemSnapshot = {
  itemId: string;
  sequenceNumber: number;
  universityIdSnapshot: string;
  universityNameThSnapshot: string;
  universityNameEnSnapshot: string;
  collectionIdSnapshot: string;
  collectionSlugSnapshot: string;
  collectionNameSnapshot: string;
  productUuidSnapshot: string;
  productIdSnapshot: string;
  productNameSnapshot: string;
  colorSnapshot: string;
  size: JerseySize;
  printedName: string;
  printedNumber: string;
  quantity: 1;
  basePriceThb: number;
  sizeSurchargeThb: number;
  unitPriceThb: number;
  lineTotalThb: number;
};

export type ValidatedOrderSnapshot = {
  orderId: string;
  submissionKey: string;
  requestFingerprint: string;
  expectedSettingsVersion: number;
  createdAt: string;
  fullName: string;
  phone: string;
  instagram: string | null;
  universityIdSnapshot: string;
  universitySlugSnapshot: string;
  universityNameThSnapshot: string;
  universityNameEnSnapshot: string;
  deliveryMethod: DeliveryMethod;
  shippingAddress: string | null;
  pickupPointIdSnapshot: string | null;
  pickupPointLabelSnapshot: string | null;
  pickupPointLocationSnapshot: string | null;
  itemCount: number;
  merchandiseSubtotalThb: number;
  discountThb: number;
  netMerchandiseThb: number;
  shippingFeeThb: number;
  totalThb: number;
  shippingFirstRateSnapshotThb: number;
  shippingAdditionalRateSnapshotThb: number;
  quantityDiscountApplied: boolean;
  quantityDiscountMinQtySnapshot: number | null;
  quantityDiscountAmountSnapshotThb: number | null;
  transferAt: string;
  items: OrderItemSnapshot[];
};

export type OrderPersistenceConfirmation = {
  outcome: "created" | "replayed";
  id: string;
  orderId: string;
  createdAt: string;
  itemCount: number;
  merchandiseSubtotalThb: number;
  discountThb: number;
  netMerchandiseThb: number;
  shippingFeeThb: number;
  totalThb: number;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
};

/**
 * Strict public tracking DTO.
 * Explicitly omits customer contact details (fullName, phone, instagram),
 * shippingAddress, staffNotes, slipFileId, and storage metadata.
 */
export type PublicTrackingOrderItemDto = {
  itemId: string;
  sequenceNumber: number;
  collectionName: string;
  productName: string;
  color: string;
  size: JerseySize;
  printedName: string;
  printedNumber: string;
  quantity: 1;
  unitPriceThb: number;
  lineTotalThb: number;
};

export type PublicTrackingOrderDto = {
  orderId: string;
  createdAt: string;
  universityNameTh: string;
  universityNameEn: string;
  deliveryMethod: DeliveryMethod;
  pickupPointLabel: string | null;
  itemCount: number;
  merchandiseSubtotalThb: number;
  discountThb: number;
  netMerchandiseThb: number;
  shippingFeeThb: number;
  totalThb: number;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  shippingProvider: string | null;
  trackingNumber: string | null;
  items: PublicTrackingOrderItemDto[];
};

export function isFulfillmentStatusCompatibleWithDelivery(
  fulfillmentStatus: FulfillmentStatus,
  deliveryMethod: DeliveryMethod
): boolean {
  if (deliveryMethod === "pickup" && fulfillmentStatus === "shipped") {
    return false;
  }
  if (deliveryMethod === "shipping" && fulfillmentStatus === "ready_for_pickup") {
    return false;
  }
  return true;
}

/**
 * Only verified, non-cancelled orders may progress into production or
 * fulfillment, and target status must match the order's delivery method.
 */
export function canSetFulfillmentStatus(
  paymentStatus: PaymentStatus,
  targetFulfillmentStatus: FulfillmentStatus,
  deliveryMethod: DeliveryMethod
): boolean {
  if (!isFulfillmentStatusCompatibleWithDelivery(targetFulfillmentStatus, deliveryMethod)) {
    return false;
  }

  if (
    targetFulfillmentStatus === "new" ||
    targetFulfillmentStatus === "cancelled"
  ) {
    return true;
  }

  return paymentStatus === "verified";
}

/**
 * Matches `public.kg_normalize_tracking_name(text)` in PostgreSQL:
 * trims outer whitespace, collapses internal whitespace runs, and lowercases.
 */
export function normalizeTrackingName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Matches `public.kg_normalize_tracking_phone(text)` in PostgreSQL:
 * strips non-digits and maps Thai international `66...` prefixes to local `0...`.
 */
export function normalizeTrackingPhone(value: string): string {
  const digits = value.replace(/[^0-9]+/g, "");
  if (digits.startsWith("66") && digits.length >= 10) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

const BANGKOK_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const BANGKOK_TIME_PATTERN = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Parses customer transfer date (`YYYY-MM-DD`) and time (`HH:mm` or `HH:mm:ss`)
 * strictly in `Asia/Bangkok` (+07:00) without allowing calendar rollover.
 * Returns an ISO-8601 UTC string suitable for PostgreSQL TIMESTAMPTZ.
 */
export function parseBangkokTransferDateTime(
  dateInput: string,
  timeInput: string
): { ok: true; iso: string } | { ok: false; message: string } {
  const dateMatch = BANGKOK_DATE_PATTERN.exec(dateInput.trim());
  const timeMatch = BANGKOK_TIME_PATTERN.exec(timeInput.trim());

  if (!dateMatch || !timeMatch) {
    return {
      ok: false,
      message: "กรุณาระบุวันที่และเวลาการโอนเงินให้ถูกต้อง"
    };
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = timeMatch[3] !== undefined ? Number(timeMatch[3]) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return {
      ok: false,
      message: "วันที่หรือเวลาการโอนเงินไม่ถูกต้อง"
    };
  }

  // Validate real calendar date (prevents Feb 31 -> Mar 3 rollover).
  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return {
      ok: false,
      message: "วันที่การโอนเงินไม่ถูกต้อง"
    };
  }

  // Thailand (Asia/Bangkok) has a fixed UTC+07:00 offset with no DST.
  const utcMillis =
    Date.UTC(year, month - 1, day, hour - 7, minute, second, 0);
  const parsed = new Date(utcMillis);

  if (Number.isNaN(parsed.getTime())) {
    return {
      ok: false,
      message: "ไม่สามารถแปลงวันและเวลาการโอนเงินได้"
    };
  }

  return { ok: true, iso: parsed.toISOString() };
}

export function formatBangkokDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(BRAND.locale, {
    timeZone: BRAND.timezone,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}
