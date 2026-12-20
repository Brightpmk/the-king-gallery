import "server-only";

import { cache } from "react";
import { displayTitle } from "@/lib/storefront/display";
import {
  getStoreCollection,
  getStoreHome,
  getStoreUniversity
} from "@/lib/server/services/storefront-service";
import type {
  StoreCollectionView,
  StoreUniversity
} from "@/lib/storefront/types";

/**
 * Read models for the flagship storefront. They only compose the existing
 * cached storefront loaders (no new queries, no schema changes), so catalog
 * visibility, pricing, and closed-collection rules stay authoritative there.
 */

export type FlagshipCampus = {
  university: StoreUniversity;
  /** Every storefront-visible collection, in admin display order. */
  collections: StoreCollectionView[];
  /**
   * The collection the home page leads with: the first purchasable collection
   * that has products, following the order the admin arranged them in.
   */
  featured: StoreCollectionView | null;
};

async function loadCampus(
  university: StoreUniversity
): Promise<FlagshipCampus> {
  const universityView = await getStoreUniversity(university.slug);
  const collections = (
    await Promise.all(
      (universityView?.collections ?? []).map((collection) =>
        getStoreCollection(university.slug, collection.slug)
      )
    )
  ).filter((view): view is StoreCollectionView => view !== null);

  const featured =
    collections.find(
      (view) => view.collection.purchasable && view.products.length > 0
    ) ?? null;

  return {
    university: { ...university, nameEn: displayTitle(university.nameEn) },
    collections,
    featured
  };
}

export const getFlagshipCampuses = cache(
  async (): Promise<FlagshipCampus[]> => {
    const { universities } = await getStoreHome();
    return Promise.all(universities.map(loadCampus));
  }
);

export const getFlagshipCampus = cache(
  async (universitySlug: string): Promise<FlagshipCampus | null> => {
    const universityView = await getStoreUniversity(universitySlug);
    return universityView ? loadCampus(universityView.university) : null;
  }
);
