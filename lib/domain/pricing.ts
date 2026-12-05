import type {
  QuantityDiscountConfig,
  ShippingRateConfig,
  SizeSurchargeMap
} from "@/lib/domain/catalog";
import type { JerseySize } from "@/lib/domain/sizes";

export const DEFAULT_SHIPPING_FIRST_ITEM_THB = 40;
export const DEFAULT_SHIPPING_ADDITIONAL_ITEM_THB = 5;

export type DeliveryMethod = "shipping" | "pickup";

export type JerseyPricingInput = {
  basePriceThb: number;
  size: JerseySize;
  collectionSizeSurcharges: SizeSurchargeMap;
};

export type JerseyPricingResult = {
  basePriceThb: number;
  sizeSurchargeThb: number;
  unitPriceThb: number;
  lineTotalThb: number;
};

export type OrderPricingInput = {
  items: readonly JerseyPricingInput[];
  deliveryMethod: DeliveryMethod;
  shippingRates: ShippingRateConfig;
  quantityDiscount: QuantityDiscountConfig;
};

export type OrderPricingBreakdown = {
  itemCount: number;
  items: JerseyPricingResult[];
  merchandiseSubtotalThb: number;
  discountThb: number;
  netMerchandiseThb: number;
  shippingFeeThb: number;
  totalThb: number;
  quantityDiscountApplied: boolean;
};

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer.`);
  }
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive integer.`);
  }
}

export function getSizeSurchargeThb(
  size: JerseySize,
  surcharges: SizeSurchargeMap
): number {
  const surcharge = surcharges[size] ?? 0;
  assertNonNegativeInteger(surcharge, `Size surcharge for ${size}`);
  return surcharge;
}

/**
 * Product unit price = actual product base price + collection surcharge for
 * chosen size. Personalization is included in unit price.
 */
export function calculateJerseyPrice(
  input: JerseyPricingInput
): JerseyPricingResult {
  assertPositiveInteger(input.basePriceThb, "Product base price");
  const sizeSurchargeThb = getSizeSurchargeThb(
    input.size,
    input.collectionSizeSurcharges
  );
  const unitPriceThb = input.basePriceThb + sizeSurchargeThb;

  if (!Number.isSafeInteger(unitPriceThb)) {
    throw new RangeError("Computed jersey unit price exceeds safe integer bounds.");
  }

  return {
    basePriceThb: input.basePriceThb,
    sizeSurchargeThb,
    unitPriceThb,
    lineTotalThb: unitPriceThb
  };
}

/**
 * Shipping rules:
 * - Pickup is always 0 THB.
 * - Empty order is 0 THB.
 * - For N >= 1 shipped jerseys: firstItemThb + (N - 1) * additionalItemThb.
 */
export function calculateShippingFeeThb(
  itemCount: number,
  deliveryMethod: DeliveryMethod,
  shippingRates: ShippingRateConfig = {
    firstItemThb: DEFAULT_SHIPPING_FIRST_ITEM_THB,
    additionalItemThb: DEFAULT_SHIPPING_ADDITIONAL_ITEM_THB
  }
): number {
  assertNonNegativeInteger(itemCount, "Item count");
  assertNonNegativeInteger(shippingRates.firstItemThb, "First item shipping rate");
  assertNonNegativeInteger(
    shippingRates.additionalItemThb,
    "Additional item shipping rate"
  );

  if (deliveryMethod === "pickup" || itemCount === 0) {
    return 0;
  }

  const fee =
    shippingRates.firstItemThb +
    (itemCount - 1) * shippingRates.additionalItemThb;

  if (!Number.isSafeInteger(fee)) {
    throw new RangeError("Computed shipping fee exceeds safe integer bounds.");
  }

  return fee;
}

/**
 * Simple store-wide quantity promotion:
 * - Disabled by default.
 * - Counts total jerseys across all collections in the order.
 * - Applies once per qualifying order (never multiplied per threshold).
 * - Clamped to merchandiseSubtotalThb so merchandise never goes negative.
 * - Never discounts shipping.
 */
export function calculateQuantityDiscountThb(
  itemCount: number,
  merchandiseSubtotalThb: number,
  config: QuantityDiscountConfig
): number {
  assertNonNegativeInteger(itemCount, "Item count");
  assertNonNegativeInteger(merchandiseSubtotalThb, "Merchandise subtotal");
  assertPositiveInteger(config.minQuantity, "Quantity discount minimum quantity");
  assertNonNegativeInteger(
    config.fixedDiscountThb,
    "Quantity discount fixed amount"
  );

  if (
    !config.enabled ||
    itemCount < config.minQuantity ||
    config.fixedDiscountThb === 0 ||
    merchandiseSubtotalThb === 0
  ) {
    return 0;
  }

  return Math.min(config.fixedDiscountThb, merchandiseSubtotalThb);
}

/**
 * Computes the complete deterministic integer-THB breakdown for an order.
 * Shared between display estimates and authoritative server calculation;
 * server code must always pass database-sourced prices and settings.
 */
export function calculateOrderPricing(
  input: OrderPricingInput
): OrderPricingBreakdown {
  const pricedItems = input.items.map(calculateJerseyPrice);
  const itemCount = pricedItems.length;

  let merchandiseSubtotalThb = 0;
  for (const item of pricedItems) {
    merchandiseSubtotalThb += item.lineTotalThb;
    if (!Number.isSafeInteger(merchandiseSubtotalThb)) {
      throw new RangeError("Merchandise subtotal exceeds safe integer bounds.");
    }
  }

  const discountThb = calculateQuantityDiscountThb(
    itemCount,
    merchandiseSubtotalThb,
    input.quantityDiscount
  );
  const netMerchandiseThb = merchandiseSubtotalThb - discountThb;
  const shippingFeeThb = calculateShippingFeeThb(
    itemCount,
    input.deliveryMethod,
    input.shippingRates
  );
  const totalThb = netMerchandiseThb + shippingFeeThb;

  if (!Number.isSafeInteger(totalThb)) {
    throw new RangeError("Order total exceeds safe integer bounds.");
  }

  return {
    itemCount,
    items: pricedItems,
    merchandiseSubtotalThb,
    discountThb,
    netMerchandiseThb,
    shippingFeeThb,
    totalThb,
    quantityDiscountApplied: discountThb > 0
  };
}
