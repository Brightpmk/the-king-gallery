import { JERSEY_SIZES, isJerseySize, type JerseySize } from "@/lib/domain/sizes";

export type SizeSurchargeMap = Record<JerseySize, number>;

export type University = {
  id: string;
  slug: string;
  nameTh: string;
  nameEn: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type Collection = {
  id: string;
  universityId: string;
  slug: string;
  name: string;
  description: string | null;
  coverImageUrl: string | null;
  sizeChartImageUrl: string | null;
  defaultPriceThb: number;
  active: boolean;
  showWhenClosed: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type CollectionSizeSurcharge = {
  id: string;
  collectionId: string;
  size: JerseySize;
  surchargeThb: number;
};

export type ProductImage = {
  id: string;
  productUuid: string;
  imageUrl: string;
  sortOrder: number;
  createdAt: string;
};

export type Product = {
  id: string;
  productId: string;
  collectionId: string;
  name: string;
  color: string;
  description: string | null;
  basePriceThb: number;
  availableSizes: JerseySize[];
  coverImageUrl: string | null;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type ProductWithGallery = Product & {
  images: ProductImage[];
};

export type ProductCatalogContext = {
  university: University;
  collection: Collection;
  product: Product;
  sizeSurcharges: SizeSurchargeMap;
};

export type PickupPoint = {
  id: string;
  universityId: string;
  label: string;
  locationInstructions: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type QuantityDiscountConfig = {
  enabled: boolean;
  minQuantity: number;
  fixedDiscountThb: number;
};

export type ShippingRateConfig = {
  firstItemThb: number;
  additionalItemThb: number;
};

export type StoreSettings = {
  defaultBasePriceThb: number | null;
  defaultSizeSurchargesThb: SizeSurchargeMap;
  shippingRates: ShippingRateConfig;
  paymentQrImageUrl: string | null;
  paymentPayeeName: string | null;
  paymentAccountLabel: string | null;
  paymentInstructions: string | null;
  maxOrderQuantity: number | null;
  quantityDiscount: QuantityDiscountConfig;
  settingsVersion: number;
  updatedAt: string;
};

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PRODUCT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/;

export function createZeroSizeSurchargeMap(): SizeSurchargeMap {
  return Object.fromEntries(
    JERSEY_SIZES.map((size) => [size, 0])
  ) as SizeSurchargeMap;
}

/**
 * Normalizes a partial or DB-sourced size surcharge map into a complete,
 * validated map covering XS through 10XL with integer nonnegative THB values.
 */
export function resolveSizeSurchargeMap(
  entries?:
    | ReadonlyArray<{ size: string; surchargeThb: number }>
    | Record<string, unknown>
    | null
): SizeSurchargeMap {
  const map = createZeroSizeSurchargeMap();

  if (!entries) {
    return map;
  }

  if (Array.isArray(entries)) {
    const surchargeEntries = entries as ReadonlyArray<{
      size: string;
      surchargeThb: number;
    }>;
    for (const entry of surchargeEntries) {
      if (
        isJerseySize(entry.size) &&
        Number.isSafeInteger(entry.surchargeThb) &&
        entry.surchargeThb >= 0
      ) {
        map[entry.size] = entry.surchargeThb;
      }
    }
    return map;
  }

  for (const [key, value] of Object.entries(entries)) {
    if (
      isJerseySize(key) &&
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0
    ) {
      map[key] = value;
    }
  }

  return map;
}

/**
 * A collection appears on the storefront only when its parent university is
 * active AND either the collection is open (`active`) or configured to display
 * as closed (`showWhenClosed`). Closed collections are never purchasable.
 */
export function isCollectionVisibleOnStorefront(
  university: Pick<University, "active">,
  collection: Pick<Collection, "active" | "showWhenClosed">
): boolean {
  if (!university.active) {
    return false;
  }
  return collection.active || collection.showWhenClosed;
}

/**
 * A product is purchasable strictly when the product AND both ancestor records
 * (collection and university) are active.
 */
export function isProductPurchasable(
  university: Pick<University, "active">,
  collection: Pick<Collection, "active">,
  product: Pick<Product, "active">
): boolean {
  return university.active && collection.active && product.active;
}

/**
 * A pickup point is eligible strictly when it is active and belongs to the
 * order's university.
 */
export function isPickupPointEligible(
  pickupPoint: Pick<PickupPoint, "active" | "universityId">,
  universityId: string
): boolean {
  return pickupPoint.active && pickupPoint.universityId === universityId;
}

/**
 * Orders sizes according to the canonical XS..10XL scale and removes duplicates.
 */
export function sortAndDeduplicateSizes(sizes: readonly JerseySize[]): JerseySize[] {
  const selected = new Set<JerseySize>(sizes);
  return JERSEY_SIZES.filter((size) => selected.has(size));
}

export function isValidSlug(value: string): boolean {
  return value.length >= 1 && value.length <= 64 && SLUG_PATTERN.test(value);
}

export function isValidProductId(value: string): boolean {
  return PRODUCT_ID_PATTERN.test(value);
}
