import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";

export const CATALOG_CACHE_TAGS = {
  all: "catalog",
  universities: "catalog:universities",
  university: (slug: string) => `catalog:university:${slug}`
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
