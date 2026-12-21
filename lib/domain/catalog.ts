import { JERSEY_SIZES, isJerseySize, type JerseySize } from "@/lib/domain/sizes";
import type { CollectionSizeGuide } from "@/lib/domain/size-guide";

export type SizeSurchargeMap = Record<JerseySize, number>;

export const IMAGE_ASPECT_RATIOS = [
  "16:9",
  "16:10",
  "4:3",
  "1:1",
  "4:5",
  "3:4",
  "auto"
] as const;

export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number];

export const IMAGE_FIT_MODES = ["contain", "cover"] as const;

export type ImageFitMode = (typeof IMAGE_FIT_MODES)[number];

export type ImageDisplayConfig = {
  aspectRatio: ImageAspectRatio;
  fit: ImageFitMode;
};

export const DEFAULT_COLLECTION_COVER_DISPLAY: ImageDisplayConfig = {
  aspectRatio: "16:10",
  fit: "cover"
};

export const DEFAULT_PRODUCT_CARD_DISPLAY: ImageDisplayConfig = {
  aspectRatio: "4:3",
  fit: "contain"
};

export const DEFAULT_HOMEPAGE_CAMPAIGN_DISPLAY: ImageDisplayConfig = {
  aspectRatio: "4:5",
  fit: "contain"
};

export type UniversityHomepageCampaign = {
  enabled: boolean;
  featuredCollectionId: string | null;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  imageAspectRatio: ImageAspectRatio;
  imageFit: ImageFitMode;
  headline: string | null;
  subtitle: string | null;
  description: string | null;
  ctaLabel: string | null;
};

export function createDefaultUniversityHomepageCampaign(): UniversityHomepageCampaign {
  return {
    enabled: true,
    featuredCollectionId: null,
    imageUrl: null,
    mobileImageUrl: null,
    imageAspectRatio: DEFAULT_HOMEPAGE_CAMPAIGN_DISPLAY.aspectRatio,
    imageFit: DEFAULT_HOMEPAGE_CAMPAIGN_DISPLAY.fit,
    headline: null,
    subtitle: null,
    description: null,
    ctaLabel: null
  };
}

export const IMAGE_ASPECT_RATIO_OPTIONS: ReadonlyArray<{
  value: ImageAspectRatio;
  label: string;
  shortLabel: string;
}> = [
  { value: "16:9", label: "16:9 — Landscape", shortLabel: "16:9" },
  { value: "16:10", label: "16:10 — Landscape", shortLabel: "16:10" },
  { value: "4:3", label: "4:3 — Landscape", shortLabel: "4:3" },
  { value: "1:1", label: "1:1 — Square", shortLabel: "1:1" },
  { value: "4:5", label: "4:5 — Portrait", shortLabel: "4:5" },
  { value: "3:4", label: "3:4 — Portrait", shortLabel: "3:4" },
  { value: "auto", label: "Auto — Original image ratio", shortLabel: "Auto" }
];

export const IMAGE_FIT_MODE_OPTIONS: ReadonlyArray<{
  value: ImageFitMode;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: "contain",
    label: "Fit (Contain)",
    shortLabel: "Fit",
    description: "Display the entire image without cropping."
  },
  {
    value: "cover",
    label: "Fill (Cover)",
    shortLabel: "Fill",
    description: "Fill the frame while preserving proportions, allowing cropping."
  }
];

export type University = {
  id: string;
  slug: string;
  nameTh: string;
  nameEn: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  homepageCampaign: UniversityHomepageCampaign;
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
  sizeGuide: CollectionSizeGuide | null;
  coverImageAspectRatio: ImageAspectRatio;
  coverImageFit: ImageFitMode;
  productImageAspectRatio: ImageAspectRatio;
  productImageFit: ImageFitMode;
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

const IMAGE_ASPECT_RATIO_SET = new Set<string>(IMAGE_ASPECT_RATIOS);
const IMAGE_FIT_MODE_SET = new Set<string>(IMAGE_FIT_MODES);

export function isImageAspectRatio(value: unknown): value is ImageAspectRatio {
  return typeof value === "string" && IMAGE_ASPECT_RATIO_SET.has(value);
}

export function isImageFitMode(value: unknown): value is ImageFitMode {
  return typeof value === "string" && IMAGE_FIT_MODE_SET.has(value);
}

export function resolveImageAspectRatio(
  value: unknown,
  fallback: ImageAspectRatio
): ImageAspectRatio {
  return isImageAspectRatio(value) ? value : fallback;
}

export function resolveImageFitMode(
  value: unknown,
  fallback: ImageFitMode
): ImageFitMode {
  return isImageFitMode(value) ? value : fallback;
}

export function getCssAspectRatio(ratio: ImageAspectRatio): string | undefined {
  switch (ratio) {
    case "16:9":
      return "16 / 9";
    case "16:10":
      return "16 / 10";
    case "4:3":
      return "4 / 3";
    case "1:1":
      return "1 / 1";
    case "4:5":
      return "4 / 5";
    case "3:4":
      return "3 / 4";
    case "auto":
      return undefined;
  }
}

export function formatImageDisplaySummary(
  aspectRatio: ImageAspectRatio,
  fit: ImageFitMode
): string {
  const ratioLabel = aspectRatio === "auto" ? "Auto" : aspectRatio;
  const fitLabel = fit === "contain" ? "Fit" : "Fill";
  return `${ratioLabel} · ${fitLabel}`;
}
