import { resolveDisplayColourLabel } from "@/lib/storefront/color-swatch";
import type {
  StoreHomeCollectionGroup,
  StoreProductSummary
} from "@/lib/storefront/types";

export type FeaturedCollectionResolution = {
  featuredCollection: StoreHomeCollectionGroup | null;
  purchasableProducts: StoreProductSummary[];
  /** Distinct valid colorway count exclusively within the featured collection. */
  distinctColorwayCount: number;
  /** Lowest unit price exclusively among purchasable products of the featured collection. */
  lowestPriceThb: number | null;
};

/**
 * Counts distinct valid colorways across a set of purchasable products.
 * Uses `resolveDisplayColourLabel` so duplicated catalog rows with stale raw
 * `color` values (e.g. "DEEP NAVY JERSEY" whose raw color stayed "JET BLACK")
 * still resolve to their true distinct colorway, while two records representing
 * the exact same colorway are not double-counted.
 */
export function countDistinctValidColorways(
  products: readonly StoreProductSummary[]
): number {
  const seen = new Set<string>();

  for (const product of products) {
    if (product.availableSizes.length === 0) {
      continue;
    }
    const label = resolveDisplayColourLabel(product.color, product.name)
      .trim()
      .toLowerCase();
    if (label.length > 0) {
      seen.add(label);
    }
  }

  return seen.size;
}

/**
 * Resolves the homepage featured collection for a university (honoring an
 * explicit admin selection when present and visible, otherwise falling back to
 * the primary open collection) and computes pricing and distinct colorway count
 * strictly from purchasable products belonging to that featured collection.
 */
export function resolveFeaturedCollectionStats(
  orderedCollections: readonly StoreHomeCollectionGroup[],
  configuredFeaturedCollectionId: string | null
): FeaturedCollectionResolution {
  const configured = configuredFeaturedCollectionId
    ? (orderedCollections.find(
        (col) => col.id === configuredFeaturedCollectionId
      ) ?? null)
    : null;

  const featuredCollection =
    configured ??
    orderedCollections.find((col) => col.purchasable && col.coverImageUrl) ??
    orderedCollections.find((col) => col.purchasable && col.products.length > 0) ??
    orderedCollections.find((col) => col.coverImageUrl) ??
    orderedCollections[0] ??
    null;

  if (!featuredCollection || !featuredCollection.purchasable) {
    return {
      featuredCollection,
      purchasableProducts: [],
      distinctColorwayCount: 0,
      lowestPriceThb: null
    };
  }

  const purchasableProducts = featuredCollection.products.filter(
    (product) => product.availableSizes.length > 0
  );

  const distinctColorwayCount =
    countDistinctValidColorways(purchasableProducts);

  const lowestPriceThb =
    purchasableProducts.length > 0
      ? Math.min(...purchasableProducts.map((p) => p.fromPriceThb))
      : null;

  return {
    featuredCollection,
    purchasableProducts,
    distinctColorwayCount,
    lowestPriceThb
  };
}
