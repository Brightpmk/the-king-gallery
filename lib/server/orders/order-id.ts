import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { BRAND } from "@/lib/domain/brand";
import type { DeliveryMethod } from "@/lib/domain/pricing";
import type { JerseySize } from "@/lib/domain/sizes";

function getBangkokYear(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: BRAND.timezone,
    year: "numeric"
  }).format(date);
}

/**
 * Generates a unique, human-readable server-authoritative order ID
 * (`KG-YYYY-XXXXXXXX`) using the Asia/Bangkok calendar year and 32 bits of
 * cryptographic randomness.
 */
export function createServerOrderId(now = new Date()): string {
  const year = getBangkokYear(now);
  const suffix = randomBytes(4).toString("hex").toUpperCase();
  return `KG-${year}-${suffix}`;
}

/**
 * Generates a unique per-jersey item identifier (`{orderId}-01`, `{orderId}-02`,
 * etc.) matching the 1-based physical jersey sequence.
 */
export function createServerOrderItemId(
  orderId: string,
  sequenceNumber: number
): string {
  const padded = String(sequenceNumber).padStart(2, "0");
  return `${orderId}-${padded}`;
}

/**
 * Generates a cryptographically random submission key (32 hex chars) suitable
 * for durable checkout idempotency.
 */
export function createSubmissionKey(): string {
  return randomBytes(16).toString("hex");
}

export type CanonicalOrderFingerprintInput = {
  universityId: string;
  fullName: string;
  phone: string;
  instagram: string | null;
  deliveryMethod: DeliveryMethod;
  shippingAddress: string | null;
  pickupPointId: string | null;
  transferAt: string;
  items: ReadonlyArray<{
    productUuid: string;
    size: JerseySize;
    printedName: string;
    printedNumber: string;
  }>;
};

/**
 * Computes a deterministic SHA-256 hex digest of the canonical order payload.
 * Stored alongside `submission_key` so legitimate retries replay the original
 * confirmation while reusing a key for a different order fails with 409.
 */
export function computeOrderRequestFingerprint(
  input: CanonicalOrderFingerprintInput
): string {
  const canonicalPayload = JSON.stringify({
    u: input.universityId,
    fn: input.fullName.trim(),
    ph: input.phone.trim(),
    ig: input.instagram?.trim() ?? null,
    dm: input.deliveryMethod,
    addr: input.shippingAddress?.trim() ?? null,
    pp: input.pickupPointId ?? null,
    tr: input.transferAt,
    items: input.items.map((item) => ({
      p: item.productUuid,
      s: item.size,
      n: item.printedName,
      no: item.printedNumber
    }))
  });

  return createHash("sha256").update(canonicalPayload).digest("hex");
}
