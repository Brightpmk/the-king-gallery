import "server-only";

import {
  resolveSizeSurchargeMap,
  type SizeSurchargeMap,
  type StoreSettings
} from "@/lib/domain/catalog";
import {
  deletePublicMediaBestEffort,
  type PublicMediaCleanupResult
} from "@/lib/server/storage/public-blob";
import {
  deleteCollectionCascadeAtomic,
  deleteProductCascadeAtomic,
  deleteUniversityCascadeAtomic,
  getStoreSettings,
  type DeleteCollectionCascadeResult,
  type DeleteProductCascadeResult,
  type DeleteUniversityCascadeResult
} from "@/lib/server/supabase/catalog-repository";

export type NewCollectionDefaults = {
  defaultPriceThb: number | null;
  sizeSurchargesThb: SizeSurchargeMap;
  active: false;
  showWhenClosed: false;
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
