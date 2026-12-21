import "server-only";

import {
  DEFAULT_COLLECTION_COVER_DISPLAY,
  DEFAULT_PRODUCT_CARD_DISPLAY,
  createZeroSizeSurchargeMap,
  isImageAspectRatio,
  isImageFitMode,
  isValidSlug,
  type Collection,
  type ImageAspectRatio,
  type ImageFitMode,
  type SizeSurchargeMap
} from "@/lib/domain/catalog";
import { JERSEY_SIZES, type JerseySize } from "@/lib/domain/sizes";
import {
  validateSizeGuideInput,
  type CollectionSizeGuide
} from "@/lib/domain/size-guide";
import { invalidateCollectionCatalogCache } from "@/lib/server/cache/catalog-cache";
import { NotFoundError, ValidationError } from "@/lib/server/errors";
import {
  optimizeCatalogImage,
  validateLosslessAssetUpload
} from "@/lib/server/media/image-validation";
import {
  deleteCollectionWithMediaCleanup,
  type MediaCleanupSummary
} from "@/lib/server/services/catalog-service";
import {
  deletePublicMediaBestEffort,
  uploadPublicMediaBuffer
} from "@/lib/server/storage/public-blob";
import {
  getUniversityById,
  type DeleteCollectionCascadeResult
} from "@/lib/server/supabase/catalog-repository";
import {
  createCollectionRow,
  getAdminCollectionById,
  getAdminCollectionContext,
  getNextCollectionSortOrder,
  listAdminCollectionsByUniversity,
  listCollectionSlugsForUniversity,
  updateCollectionRow,
  updateCollectionSortOrders,
  upsertCollectionSizeSurcharges,
  type AdminCollectionContext,
  type AdminCollectionRecord
} from "@/lib/server/supabase/collection-admin-repository";
import { filterUnreferencedMediaUrls } from "@/lib/server/supabase/university-admin-repository";

const MAX_COLLECTION_NAME_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_PRICE_THB = 100_000;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type CollectionMediaSlot = "cover" | "size_chart";

export type CreateCollectionInput = {
  universityId: string;
  name: string;
  slug: string;
  description?: string | null;
  defaultPriceThb: number;
  active?: boolean;
  showWhenClosed?: boolean;
  sizeSurcharges?: Record<string, unknown>;
  coverImageAspectRatio?: unknown;
  coverImageFit?: unknown;
  productImageAspectRatio?: unknown;
  productImageFit?: unknown;
  sizeGuide?: unknown;
};

export type UpdateCollectionInput = {
  name?: string;
  slug?: string;
  description?: string | null;
  defaultPriceThb?: number;
  active?: boolean;
  showWhenClosed?: boolean;
  sizeSurcharges?: Record<string, unknown>;
  coverImageAspectRatio?: unknown;
  coverImageFit?: unknown;
  productImageAspectRatio?: unknown;
  productImageFit?: unknown;
  sizeGuide?: unknown;
};

function assertUuid(id: string, label = "identifier"): void {
  if (!UUID_PATTERN.test(id)) {
    throw new ValidationError(`Invalid ${label}.`);
  }
}

export function normalizeCollectionSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

function validateSurchargeInput(
  raw: Record<string, unknown> | undefined,
  fieldErrors: Record<string, string>
): SizeSurchargeMap | undefined {
  if (raw === undefined) {
    return undefined;
  }

  const map = createZeroSizeSurchargeMap();
  for (const size of JERSEY_SIZES) {
    const value = raw[size];
    if (value === undefined || value === null || value === "") {
      map[size] = 0;
      continue;
    }

    const numeric = typeof value === "number" ? value : Number(value);
    if (
      !Number.isSafeInteger(numeric) ||
      numeric < 0 ||
      numeric > MAX_PRICE_THB
    ) {
      fieldErrors[`surcharge.${size}`] =
        `Surcharge for ${size} must be an integer between 0 and ${MAX_PRICE_THB} THB.`;
    } else {
      map[size as JerseySize] = numeric;
    }
  }

  return map;
}

function validateCollectionFields(
  input: {
    name?: string;
    slug?: string;
    description?: string | null;
    defaultPriceThb?: number;
    sizeSurcharges?: Record<string, unknown>;
    coverImageAspectRatio?: unknown;
    coverImageFit?: unknown;
    productImageAspectRatio?: unknown;
    productImageFit?: unknown;
    sizeGuide?: unknown;
  },
  requireAll: boolean
): {
  name?: string;
  slug?: string;
  description?: string | null;
  defaultPriceThb?: number;
  sizeSurcharges?: SizeSurchargeMap;
  coverImageAspectRatio?: ImageAspectRatio;
  coverImageFit?: ImageFitMode;
  productImageAspectRatio?: ImageAspectRatio;
  productImageFit?: ImageFitMode;
  sizeGuide?: CollectionSizeGuide | null;
} {
  const fieldErrors: Record<string, string> = {};
  const validated: {
    name?: string;
    slug?: string;
    description?: string | null;
    defaultPriceThb?: number;
    sizeSurcharges?: SizeSurchargeMap;
    coverImageAspectRatio?: ImageAspectRatio;
    coverImageFit?: ImageFitMode;
    productImageAspectRatio?: ImageAspectRatio;
    productImageFit?: ImageFitMode;
    sizeGuide?: CollectionSizeGuide | null;
  } = {};

  if (requireAll || input.name !== undefined) {
    const trimmed = (input.name ?? "").trim();
    if (!trimmed) {
      fieldErrors.name = "Collection name is required.";
    } else if (trimmed.length > MAX_COLLECTION_NAME_LENGTH) {
      fieldErrors.name = `Collection name must be ${MAX_COLLECTION_NAME_LENGTH} characters or fewer.`;
    } else {
      validated.name = trimmed;
    }
  }

  if (requireAll || input.slug !== undefined) {
    const normalized = normalizeCollectionSlug(input.slug ?? "");
    if (!normalized || !isValidSlug(normalized)) {
      fieldErrors.slug =
        "Slug must be 1–64 lowercase letters, digits, or single hyphens.";
    } else {
      validated.slug = normalized;
    }
  }

  if (input.description !== undefined) {
    const trimmed = (input.description ?? "").trim();
    if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
      fieldErrors.description = `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`;
    } else {
      validated.description = trimmed.length > 0 ? trimmed : null;
    }
  }

  if (requireAll || input.defaultPriceThb !== undefined) {
    const price = Number(input.defaultPriceThb);
    if (!Number.isSafeInteger(price) || price <= 0 || price > MAX_PRICE_THB) {
      fieldErrors.defaultPriceThb =
        `Default price must be a positive integer THB (1–${MAX_PRICE_THB}).`;
    } else {
      validated.defaultPriceThb = price;
    }
  }

  if (input.sizeSurcharges !== undefined) {
    validated.sizeSurcharges = validateSurchargeInput(
      input.sizeSurcharges,
      fieldErrors
    );
  }

  if (input.coverImageAspectRatio !== undefined) {
    if (!isImageAspectRatio(input.coverImageAspectRatio)) {
      fieldErrors.coverImageAspectRatio =
        "Invalid collection cover aspect ratio.";
    } else {
      validated.coverImageAspectRatio = input.coverImageAspectRatio;
    }
  }

  if (input.coverImageFit !== undefined) {
    if (!isImageFitMode(input.coverImageFit)) {
      fieldErrors.coverImageFit = "Invalid collection cover image fit mode.";
    } else {
      validated.coverImageFit = input.coverImageFit;
    }
  }

  if (input.productImageAspectRatio !== undefined) {
    if (!isImageAspectRatio(input.productImageAspectRatio)) {
      fieldErrors.productImageAspectRatio =
        "Invalid product card aspect ratio.";
    } else {
      validated.productImageAspectRatio = input.productImageAspectRatio;
    }
  }

  if (input.productImageFit !== undefined) {
    if (!isImageFitMode(input.productImageFit)) {
      fieldErrors.productImageFit = "Invalid product card image fit mode.";
    } else {
      validated.productImageFit = input.productImageFit;
    }
  }

  if (input.sizeGuide !== undefined) {
    const check = validateSizeGuideInput(input.sizeGuide);
    if (!check.ok) {
      Object.assign(fieldErrors, check.fieldErrors);
    } else {
      validated.sizeGuide = check.value;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ValidationError(
      "Please check the highlighted collection fields.",
      fieldErrors
    );
  }

  return validated;
}

export async function listAdminCollectionsForUniversity(
  universityId: string
): Promise<AdminCollectionRecord[]> {
  assertUuid(universityId, "university identifier");
  const university = await getUniversityById(universityId);
  if (!university) {
    throw new NotFoundError("University not found.");
  }

  return listAdminCollectionsByUniversity(universityId);
}

export async function getCollectionAdminContextById(
  collectionId: string
): Promise<AdminCollectionContext | null> {
  assertUuid(collectionId, "collection identifier");
  return getAdminCollectionContext(collectionId);
}

export async function createAdminCollection(
  input: CreateCollectionInput
): Promise<AdminCollectionRecord> {
  assertUuid(input.universityId, "university identifier");
  const validated = validateCollectionFields(input, true);
  const [university, sortOrder] = await Promise.all([
    getUniversityById(input.universityId),
    getNextCollectionSortOrder(input.universityId)
  ]);
  if (!university) {
    throw new NotFoundError("Parent university not found.");
  }

  const surcharges = validated.sizeSurcharges ?? createZeroSizeSurchargeMap();

  const created = await createCollectionRow({
    universityId: university.id,
    slug: validated.slug!,
    name: validated.name!,
    description: validated.description ?? null,
    coverImageAspectRatio:
      validated.coverImageAspectRatio ??
      DEFAULT_COLLECTION_COVER_DISPLAY.aspectRatio,
    coverImageFit:
      validated.coverImageFit ?? DEFAULT_COLLECTION_COVER_DISPLAY.fit,
    productImageAspectRatio:
      validated.productImageAspectRatio ??
      DEFAULT_PRODUCT_CARD_DISPLAY.aspectRatio,
    productImageFit:
      validated.productImageFit ?? DEFAULT_PRODUCT_CARD_DISPLAY.fit,
    defaultPriceThb: validated.defaultPriceThb!,
    ...(validated.sizeGuide !== undefined
      ? { sizeGuide: validated.sizeGuide }
      : {}),
    active: input.active ?? false,
    showWhenClosed: input.showWhenClosed ?? false,
    sortOrder
  });

  await upsertCollectionSizeSurcharges(created.id, surcharges);

  invalidateCollectionCatalogCache({
    universitySlug: university.slug,
    collectionSlugs: [created.slug]
  });

  return {
    ...created,
    sizeSurcharges: surcharges,
    productCount: 0,
    sampleProductImageUrl: null
  };
}

export async function updateAdminCollection(
  collectionId: string,
  input: UpdateCollectionInput
): Promise<AdminCollectionRecord> {
  assertUuid(collectionId, "collection identifier");

  const context = await getAdminCollectionContext(collectionId);
  if (!context) {
    throw new NotFoundError("Collection not found.");
  }

  const validated = validateCollectionFields(input, false);
  const hasActive = typeof input.active === "boolean";
  const hasShowClosed = typeof input.showWhenClosed === "boolean";

  const hasCollectionPatch =
    validated.name !== undefined ||
    validated.slug !== undefined ||
    validated.description !== undefined ||
    validated.defaultPriceThb !== undefined ||
    validated.coverImageAspectRatio !== undefined ||
    validated.coverImageFit !== undefined ||
    validated.productImageAspectRatio !== undefined ||
    validated.productImageFit !== undefined ||
    validated.sizeGuide !== undefined ||
    hasActive ||
    hasShowClosed;

  if (!hasCollectionPatch && validated.sizeSurcharges === undefined) {
    throw new ValidationError("No valid collection fields were provided to update.");
  }

  const [updated] = await Promise.all([
    hasCollectionPatch
      ? updateCollectionRow(collectionId, {
          ...(validated.name !== undefined ? { name: validated.name } : {}),
          ...(validated.slug !== undefined ? { slug: validated.slug } : {}),
          ...(validated.description !== undefined
            ? { description: validated.description }
            : {}),
          ...(validated.defaultPriceThb !== undefined
            ? { defaultPriceThb: validated.defaultPriceThb }
            : {}),
          ...(validated.coverImageAspectRatio !== undefined
            ? { coverImageAspectRatio: validated.coverImageAspectRatio }
            : {}),
          ...(validated.coverImageFit !== undefined
            ? { coverImageFit: validated.coverImageFit }
            : {}),
          ...(validated.productImageAspectRatio !== undefined
            ? { productImageAspectRatio: validated.productImageAspectRatio }
            : {}),
          ...(validated.productImageFit !== undefined
            ? { productImageFit: validated.productImageFit }
            : {}),
          ...(validated.sizeGuide !== undefined
            ? { sizeGuide: validated.sizeGuide }
            : {}),
          ...(hasActive ? { active: input.active } : {}),
          ...(hasShowClosed ? { showWhenClosed: input.showWhenClosed } : {})
        })
      : Promise.resolve<Collection>(context.collection),
    validated.sizeSurcharges !== undefined
      ? upsertCollectionSizeSurcharges(collectionId, validated.sizeSurcharges)
      : Promise.resolve()
  ]);

  const finalSurcharges =
    validated.sizeSurcharges ?? context.collection.sizeSurcharges;

  invalidateCollectionCatalogCache({
    universitySlug: context.university.slug,
    collectionSlugs: [context.collection.slug, updated.slug]
  });

  return {
    ...updated,
    sizeSurcharges: finalSurcharges,
    productCount: context.collection.productCount,
    sampleProductImageUrl: context.collection.sampleProductImageUrl
  };
}

function buildUniqueDuplicateSlug(
  baseSlug: string,
  existingSlugs: ReadonlySet<string>
): string {
  const cleanBase = baseSlug.slice(0, 54).replace(/-+$/, "");
  let candidate = `${cleanBase}-copy`;
  let counter = 2;

  while (existingSlugs.has(candidate)) {
    const suffix = `-copy-${counter}`;
    candidate = `${baseSlug.slice(0, 64 - suffix.length).replace(/-+$/, "")}${suffix}`;
    counter += 1;
  }

  return candidate;
}

/**
 * Duplicates a collection's settings, defaults, per-size surcharges, and size
 * chart ONLY (never duplicates products). Starts inactive as a safety default.
 */
export async function duplicateAdminCollectionSettings(
  collectionId: string
): Promise<AdminCollectionRecord> {
  assertUuid(collectionId, "collection identifier");

  const context = await getAdminCollectionContext(collectionId);
  if (!context) {
    throw new NotFoundError("Collection not found.");
  }

  const [existingSlugs, nextSortOrder] = await Promise.all([
    listCollectionSlugsForUniversity(context.university.id),
    getNextCollectionSortOrder(context.university.id)
  ]);

  const newSlug = buildUniqueDuplicateSlug(
    context.collection.slug,
    existingSlugs
  );
  const newName = `${context.collection.name} (Copy)`.slice(
    0,
    MAX_COLLECTION_NAME_LENGTH
  );

  const created = await createCollectionRow({
    universityId: context.university.id,
    slug: newSlug,
    name: newName,
    description: context.collection.description,
    coverImageUrl: null,
    sizeChartImageUrl: context.collection.sizeChartImageUrl,
    sizeGuide: context.collection.sizeGuide
      ? {
          unit: context.collection.sizeGuide.unit,
          columns: context.collection.sizeGuide.columns.map((c) => ({ ...c })),
          rows: context.collection.sizeGuide.rows.map((r) => ({
            size: r.size,
            values: { ...r.values }
          })),
          note: context.collection.sizeGuide.note
        }
      : null,
    coverImageAspectRatio: context.collection.coverImageAspectRatio,
    coverImageFit: context.collection.coverImageFit,
    productImageAspectRatio: context.collection.productImageAspectRatio,
    productImageFit: context.collection.productImageFit,
    defaultPriceThb: context.collection.defaultPriceThb,
    active: false,
    showWhenClosed: context.collection.showWhenClosed,
    sortOrder: nextSortOrder
  });

  await upsertCollectionSizeSurcharges(
    created.id,
    context.collection.sizeSurcharges
  );

  invalidateCollectionCatalogCache({
    universitySlug: context.university.slug,
    collectionSlugs: [created.slug]
  });

  return {
    ...created,
    sizeSurcharges: context.collection.sizeSurcharges,
    productCount: 0,
    sampleProductImageUrl: null
  };
}

export async function reorderAdminCollections(
  universityId: string,
  orderedIds: readonly string[]
): Promise<AdminCollectionRecord[]> {
  assertUuid(universityId, "university identifier");
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw new ValidationError(
      "Provide the complete ordered list of collection IDs."
    );
  }

  const [university, existing] = await Promise.all([
    getUniversityById(universityId),
    listAdminCollectionsByUniversity(universityId)
  ]);
  if (!university) {
    throw new NotFoundError("University not found.");
  }

  const existingById = new Map(existing.map((c) => [c.id, c]));
  const uniqueRequested = new Set(orderedIds);

  if (
    uniqueRequested.size !== orderedIds.length ||
    uniqueRequested.size !== existingById.size ||
    orderedIds.some((id) => !existingById.has(id))
  ) {
    throw new ValidationError(
      "Collection reorder payload must match the exact current set of collections in this university."
    );
  }

  const currentSortOrderById = new Map(
    existing.map((c) => [c.id, c.sortOrder])
  );
  await updateCollectionSortOrders(universityId, orderedIds, currentSortOrderById);
  invalidateCollectionCatalogCache({
    universitySlug: university.slug,
    collectionSlugs: existing.map((c) => c.slug)
  });

  return orderedIds.map((id, index) => ({
    ...existingById.get(id)!,
    sortOrder: index
  }));
}

/**
 * Uploads or replaces a collection cover image (optimized WebP) or size chart
 * (lossless validated original to preserve text/measurement legibility).
 */
export async function uploadCollectionMedia(params: {
  collectionId: string;
  slot: CollectionMediaSlot;
  file: File | null;
}): Promise<{ collection: AdminCollectionRecord; replacedMediaCleaned: boolean }> {
  assertUuid(params.collectionId, "collection identifier");

  if (params.slot !== "cover" && params.slot !== "size_chart") {
    throw new ValidationError("Media slot must be 'cover' or 'size_chart'.");
  }

  const context = await getAdminCollectionContext(params.collectionId);
  if (!context) {
    throw new NotFoundError("Collection not found.");
  }

  const processed =
    params.slot === "cover"
      ? await optimizeCatalogImage(params.file, "cover")
      : await validateLosslessAssetUpload(params.file, "size_chart");

  const uploaded = await uploadPublicMediaBuffer({
    namespace: params.slot === "cover" ? "collections" : "size-charts",
    scopeId: context.collection.id,
    buffer: processed.buffer,
    mimeType: processed.mimeType,
    extension: processed.extension
  });

  const previousUrl =
    params.slot === "cover"
      ? context.collection.coverImageUrl
      : context.collection.sizeChartImageUrl;

  let updated: Collection;
  try {
    updated = await updateCollectionRow(
      context.collection.id,
      params.slot === "cover"
        ? { coverImageUrl: uploaded.url }
        : { sizeChartImageUrl: uploaded.url }
    );
  } catch (error) {
    await deletePublicMediaBestEffort(uploaded.url);
    throw error;
  }

  let replacedMediaCleaned = false;
  if (previousUrl && previousUrl !== uploaded.url) {
    const safeToDelete = await filterUnreferencedMediaUrls([previousUrl]);
    for (const url of safeToDelete) {
      const cleanup = await deletePublicMediaBestEffort(url);
      if (cleanup.status === "deleted") {
        replacedMediaCleaned = true;
      }
    }
  }

  invalidateCollectionCatalogCache({
    universitySlug: context.university.slug,
    collectionSlugs: [updated.slug]
  });

  return {
    collection: {
      ...updated,
      sizeSurcharges: context.collection.sizeSurcharges,
      productCount: context.collection.productCount,
      sampleProductImageUrl: context.collection.sampleProductImageUrl
    },
    replacedMediaCleaned
  };
}

export async function removeCollectionMedia(params: {
  collectionId: string;
  slot: CollectionMediaSlot;
}): Promise<{ collection: AdminCollectionRecord; mediaCleaned: boolean }> {
  assertUuid(params.collectionId, "collection identifier");

  if (params.slot !== "cover" && params.slot !== "size_chart") {
    throw new ValidationError("Media slot must be 'cover' or 'size_chart'.");
  }

  const context = await getAdminCollectionContext(params.collectionId);
  if (!context) {
    throw new NotFoundError("Collection not found.");
  }

  const previousUrl =
    params.slot === "cover"
      ? context.collection.coverImageUrl
      : context.collection.sizeChartImageUrl;

  const updated = await updateCollectionRow(
    context.collection.id,
    params.slot === "cover"
      ? { coverImageUrl: null }
      : { sizeChartImageUrl: null }
  );

  let mediaCleaned = false;
  if (previousUrl) {
    const safeToDelete = await filterUnreferencedMediaUrls([previousUrl]);
    for (const url of safeToDelete) {
      const cleanup = await deletePublicMediaBestEffort(url);
      if (cleanup.status === "deleted") {
        mediaCleaned = true;
      }
    }
  }

  invalidateCollectionCatalogCache({
    universitySlug: context.university.slug,
    collectionSlugs: [updated.slug]
  });

  return {
    collection: {
      ...updated,
      sizeSurcharges: context.collection.sizeSurcharges,
      productCount: context.collection.productCount,
      sampleProductImageUrl: context.collection.sampleProductImageUrl
    },
    mediaCleaned
  };
}

export async function deleteAdminCollection(
  collectionId: string
): Promise<DeleteCollectionCascadeResult & { mediaCleanup: MediaCleanupSummary }> {
  assertUuid(collectionId, "collection identifier");

  const context = await getAdminCollectionContext(collectionId);
  if (!context) {
    throw new NotFoundError("Collection not found.");
  }

  const existingRecord = await getAdminCollectionById(collectionId);
  const deleted = await deleteCollectionWithMediaCleanup(collectionId);
  if (!deleted) {
    throw new NotFoundError("Collection not found.");
  }

  invalidateCollectionCatalogCache({
    universitySlug: context.university.slug,
    collectionSlugs: [existingRecord?.slug ?? context.collection.slug]
  });

  return deleted;
}
