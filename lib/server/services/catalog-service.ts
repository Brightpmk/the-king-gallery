import "server-only";

import {
  isCollectionVisibleOnStorefront,
  isProductPurchasable,
  resolveSizeSurchargeMap,
  type Collection,
  type PickupPoint,
  type Product,
  type ProductWithGallery,
  type SizeSurchargeMap,
  type StoreSettings,
  type University
} from "@/lib/domain/catalog";
import { NotFoundError } from "@/lib/server/errors";
import {
  deletePublicMediaBestEffort,
  type PublicMediaCleanupResult
} from "@/lib/server/storage/public-blob";
import {
  deleteCollectionCascadeAtomic,
  deleteProductCascadeAtomic,
  deleteUniversityCascadeAtomic,
  getCollectionBySlug,
  getCollectionsByIds,
  getProductByPublicId,
  getSizeSurchargesByCollectionIds,
  getStoreSettings,
  getUniversityById,
  getUniversityBySlug,
  listCollectionsByUniversity,
  listPickupPointsByUniversity,
  listProductsByCollection,
  listUniversities,
  type DeleteCollectionCascadeResult,
  type DeleteProductCascadeResult,
  type DeleteUniversityCascadeResult
} from "@/lib/server/supabase/catalog-repository";

export type StorefrontCollectionView = {
  university: University;
  collection: Collection;
  purchasable: boolean;
  sizeSurcharges: SizeSurchargeMap;
  products: Product[];
};

export type StorefrontProductDetailView = {
  university: University;
  collection: Collection;
  product: ProductWithGallery;
  sizeSurcharges: SizeSurchargeMap;
  purchasable: boolean;
};

export type NewCollectionDefaults = {
  defaultPriceThb: number | null;
  sizeSurchargesThb: SizeSurchargeMap;
  active: false;
  showWhenClosed: false;
};

export type NewProductDefaults = {
  basePriceThb: number;
  active: false;
};

/**
 * Copies current global defaults into a new collection draft.
 * Changing store_settings later never mutates existing collections.
 */
export function buildNewCollectionDefaults(
  settings: StoreSettings
): NewCollectionDefaults {
  return {
    defaultPriceThb: settings.defaultBasePriceThb,
    sizeSurchargesThb: resolveSizeSurchargeMap(settings.defaultSizeSurchargesThb),
    active: false,
    showWhenClosed: false
  };
}

/**
 * Copies a collection's default price into a new product draft.
 * Changing a collection default never silently reprices existing products.
 */
export function buildNewProductDefaults(
  collection: Pick<Collection, "defaultPriceThb">
): NewProductDefaults {
  return {
    basePriceThb: collection.defaultPriceThb,
    active: false
  };
}

export async function listActiveUniversities(): Promise<University[]> {
  return listUniversities({ activeOnly: true });
}

export async function getVisibleCollectionsForUniversitySlug(
  universitySlug: string
): Promise<{
  university: University;
  collections: Array<Collection & { purchasable: boolean }>;
  eligiblePickupPoints: PickupPoint[];
}> {
  const university = await getUniversityBySlug(universitySlug);
  if (!university || !university.active) {
    throw new NotFoundError("University not found.");
  }

  const [allCollections, eligiblePickupPoints] = await Promise.all([
    listCollectionsByUniversity(university.id),
    listPickupPointsByUniversity(university.id, { activeOnly: true })
  ]);

  const visible = allCollections
    .filter((collection) => isCollectionVisibleOnStorefront(university, collection))
    .map((collection) => ({
      ...collection,
      purchasable: university.active && collection.active
    }));

  return {
    university,
    collections: visible,
    eligiblePickupPoints
  };
}

export async function getStorefrontCollectionBySlugs(
  universitySlug: string,
  collectionSlug: string
): Promise<StorefrontCollectionView> {
  const university = await getUniversityBySlug(universitySlug);
  if (!university || !university.active) {
    throw new NotFoundError("University not found.");
  }

  const collection = await getCollectionBySlug(university.id, collectionSlug);
  if (!collection || !isCollectionVisibleOnStorefront(university, collection)) {
    throw new NotFoundError("Collection not found.");
  }

  const [products, surchargeMap] = await Promise.all([
    listProductsByCollection(collection.id, { activeOnly: true }),
    getSizeSurchargesByCollectionIds([collection.id])
  ]);

  return {
    university,
    collection,
    purchasable: university.active && collection.active,
    sizeSurcharges:
      surchargeMap.get(collection.id) ?? resolveSizeSurchargeMap(null),
    products
  };
}

export async function getStorefrontProductDetail(
  productId: string
): Promise<StorefrontProductDetailView> {
  const product = await getProductByPublicId(productId);
  if (!product || !product.active) {
    throw new NotFoundError("Product not found.");
  }

  const collections = await getCollectionsByIds([product.collectionId]);
  const collection = collections.get(product.collectionId);
  if (!collection) {
    throw new NotFoundError("Product collection not found.");
  }

  const university = await getUniversityById(collection.universityId);
  if (
    !university ||
    !university.active ||
    !isCollectionVisibleOnStorefront(university, collection)
  ) {
    throw new NotFoundError("Product not found.");
  }

  const surchargeMap = await getSizeSurchargesByCollectionIds([collection.id]);

  return {
    university,
    collection,
    product,
    sizeSurcharges:
      surchargeMap.get(collection.id) ?? resolveSizeSurchargeMap(null),
    purchasable: isProductPurchasable(university, collection, product)
  };
}

export async function getAuthoritativeStoreSettings(): Promise<StoreSettings> {
  return getStoreSettings();
}

// ── DB-First Transactional Catalog Deletes + Safe Public Blob Cleanup ───────

export type MediaCleanupSummary = {
  attempted: number;
  deleted: number;
  skipped: number;
  failed: number;
};

async function cleanupUnreferencedPublicMedia(
  urls: readonly string[]
): Promise<MediaCleanupSummary> {
  const summary: MediaCleanupSummary = {
    attempted: urls.length,
    deleted: 0,
    skipped: 0,
    failed: 0
  };

  for (const url of urls) {
    const result: PublicMediaCleanupResult =
      await deletePublicMediaBestEffort(url);
    if (result.status === "deleted") summary.deleted += 1;
    else if (result.status === "skipped") summary.skipped += 1;
    else summary.failed += 1;
  }

  return summary;
}

/**
 * Deletes a university and all catalog descendants atomically (never affecting
 * historical order snapshots), then performs best-effort cleanup of Blob URLs
 * confirmed unreferenced by any remaining catalog or settings row.
 */
export async function deleteUniversityWithMediaCleanup(
  universityId: string
): Promise<
  (DeleteUniversityCascadeResult & { mediaCleanup: MediaCleanupSummary }) | null
> {
  const deleted = await deleteUniversityCascadeAtomic(universityId);
  if (!deleted) {
    return null;
  }

  const mediaCleanup = await cleanupUnreferencedPublicMedia(
    deleted.cleanupMediaUrls
  );

  return {
    ...deleted,
    mediaCleanup
  };
}

export async function deleteCollectionWithMediaCleanup(
  collectionId: string
): Promise<
  (DeleteCollectionCascadeResult & { mediaCleanup: MediaCleanupSummary }) | null
> {
  const deleted = await deleteCollectionCascadeAtomic(collectionId);
  if (!deleted) {
    return null;
  }

  const mediaCleanup = await cleanupUnreferencedPublicMedia(
    deleted.cleanupMediaUrls
  );

  return {
    ...deleted,
    mediaCleanup
  };
}

export async function deleteProductWithMediaCleanup(
  productUuid: string
): Promise<
  (DeleteProductCascadeResult & { mediaCleanup: MediaCleanupSummary }) | null
> {
  const deleted = await deleteProductCascadeAtomic(productUuid);
  if (!deleted) {
    return null;
  }

  const mediaCleanup = await cleanupUnreferencedPublicMedia(
    deleted.cleanupMediaUrls
  );

  return {
    ...deleted,
    mediaCleanup
  };
}
