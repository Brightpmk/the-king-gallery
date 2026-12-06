import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";

export const CATALOG_CACHE_TAGS = {
  all: "catalog",
  settings: "catalog:settings",
  universities: "catalog:universities",
  university: (slug: string) => `catalog:university:${slug}`,
  collection: (universitySlug: string, collectionSlug: string) =>
    `catalog:collection:${universitySlug}:${collectionSlug}`,
  product: (productId: string) => `catalog:product:${productId}`
} as const;

/**
 * Invalidates storefront catalog caches affected by university mutations.
 * Safe to invoke from Route Handlers; silently ignores non-request contexts.
 */
export function invalidateUniversityCatalogCache(
  affectedSlugs: ReadonlyArray<string | null | undefined> = []
): void {
  try {
    revalidateTag(CATALOG_CACHE_TAGS.all, { expire: 0 });
    revalidateTag(CATALOG_CACHE_TAGS.universities, { expire: 0 });
    revalidatePath("/");

    const seen = new Set<string>();
    for (const rawSlug of affectedSlugs) {
      const slug = rawSlug?.trim();
      if (!slug || seen.has(slug)) {
        continue;
      }
      seen.add(slug);
      revalidateTag(CATALOG_CACHE_TAGS.university(slug), { expire: 0 });
      revalidatePath(`/shop/${slug}`);
    }
  } catch {
    // Allow service functions to be exercised outside a Next.js request lifecycle.
  }
}

/**
 * Invalidates storefront catalog caches affected by collection mutations.
 */
export function invalidateCollectionCatalogCache(params: {
  universitySlug?: string | null;
  collectionSlugs?: ReadonlyArray<string | null | undefined>;
}): void {
  try {
    revalidateTag(CATALOG_CACHE_TAGS.all, { expire: 0 });
    revalidatePath("/");

    const uniSlug = params.universitySlug?.trim();
    if (!uniSlug) {
      return;
    }

    revalidateTag(CATALOG_CACHE_TAGS.university(uniSlug), { expire: 0 });
    revalidatePath(`/shop/${uniSlug}`);

    const seen = new Set<string>();
    for (const rawSlug of params.collectionSlugs ?? []) {
      const colSlug = rawSlug?.trim();
      if (!colSlug || seen.has(colSlug)) {
        continue;
      }
      seen.add(colSlug);
      revalidateTag(CATALOG_CACHE_TAGS.collection(uniSlug, colSlug), {
        expire: 0
      });
      revalidatePath(`/shop/${uniSlug}/${colSlug}`);
    }
  } catch {
    // Allow service functions to be exercised outside a Next.js request lifecycle.
  }
}

/**
 * Invalidates storefront catalog caches affected by product or gallery mutations.
 */
export function invalidateProductCatalogCache(params: {
  universitySlug?: string | null;
  collectionSlug?: string | null;
  productIds?: ReadonlyArray<string | null | undefined>;
}): void {
  invalidateCollectionCatalogCache({
    universitySlug: params.universitySlug,
    collectionSlugs: params.collectionSlug ? [params.collectionSlug] : []
  });

  try {
    const seen = new Set<string>();
    for (const rawId of params.productIds ?? []) {
      const productId = rawId?.trim();
      if (!productId || seen.has(productId)) {
        continue;
      }
      seen.add(productId);
      revalidateTag(CATALOG_CACHE_TAGS.product(productId), { expire: 0 });
      revalidatePath(`/products/${productId}`);
    }
  } catch {
    // Allow service functions to be exercised outside a Next.js request lifecycle.
  }
}

/**
 * Invalidates storefront caches affected by store settings or pickup point changes.
 */
export function invalidateStoreSettingsCache(
  affectedUniversitySlugs: ReadonlyArray<string | null | undefined> = []
): void {
  try {
    revalidateTag(CATALOG_CACHE_TAGS.all, { expire: 0 });
    revalidateTag(CATALOG_CACHE_TAGS.settings, { expire: 0 });
    revalidatePath("/");
    revalidatePath("/checkout");

    const seen = new Set<string>();
    for (const rawSlug of affectedUniversitySlugs) {
      const slug = rawSlug?.trim();
      if (!slug || seen.has(slug)) {
        continue;
      }
      seen.add(slug);
      revalidateTag(CATALOG_CACHE_TAGS.university(slug), { expire: 0 });
      revalidatePath(`/shop/${slug}`);
    }
  } catch {
    // Allow service functions to be exercised outside a Next.js request lifecycle.
  }
}
