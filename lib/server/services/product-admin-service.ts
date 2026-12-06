import "server-only";

import {
  isValidProductId,
  sortAndDeduplicateSizes
} from "@/lib/domain/catalog";
import { isJerseySize, type JerseySize } from "@/lib/domain/sizes";
import { invalidateProductCatalogCache } from "@/lib/server/cache/catalog-cache";
import { NotFoundError, ValidationError } from "@/lib/server/errors";
import { optimizeCatalogImage } from "@/lib/server/media/image-validation";
import {
  deleteProductWithMediaCleanup,
  type MediaCleanupSummary
} from "@/lib/server/services/catalog-service";
import {
  deletePublicMediaBestEffort,
  uploadPublicMediaBuffer
} from "@/lib/server/storage/public-blob";
import {
  reorderProductImagesAtomic,
  type DeleteProductCascadeResult
} from "@/lib/server/supabase/catalog-repository";
import { getAdminCollectionContext } from "@/lib/server/supabase/collection-admin-repository";
import {
  bulkUpdateProductsInCollection,
  createProductRow,
  deleteProductImageRow,
  getAdminProductByUuid,
  getNextProductSortOrder,
  getProductImageById,
  insertProductImagesRows,
  listAdminProductsByCollection,
  listExistingProductPublicIds,
  updateProductImageUrl,
  updateProductRow,
  updateProductSortOrders,
  type AdminProductRecord
} from "@/lib/server/supabase/product-admin-repository";
import { filterUnreferencedMediaUrls } from "@/lib/server/supabase/university-admin-repository";

const MAX_PRODUCT_NAME_LENGTH = 120;
const MAX_COLOR_LENGTH = 80;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_PRICE_THB = 100_000;
const MAX_GALLERY_IMAGES_PER_PRODUCT = 20;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type CreateProductInput = {
  collectionId: string;
  productId: string;
  name: string;
  color: string;
  description?: string | null;
  basePriceThb: number;
  availableSizes: string[];
  active?: boolean;
};

export type UpdateProductInput = {
  name?: string;
  color?: string;
  description?: string | null;
  basePriceThb?: number;
  availableSizes?: string[];
  active?: boolean;
};

function assertUuid(id: string, label = "identifier"): void {
  if (!UUID_PATTERN.test(id)) {
    throw new ValidationError(`Invalid ${label}.`);
  }
}

export function normalizeProductPublicId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[^A-Z0-9]+/, "")
    .slice(0, 64);
}

function validateProductFields(
  input: {
    productId?: string;
    name?: string;
    color?: string;
    description?: string | null;
    basePriceThb?: number;
    availableSizes?: string[];
  },
  requireAll: boolean
): {
  productId?: string;
  name?: string;
  color?: string;
  description?: string | null;
  basePriceThb?: number;
  availableSizes?: JerseySize[];
} {
  const fieldErrors: Record<string, string> = {};
  const validated: {
    productId?: string;
    name?: string;
    color?: string;
    description?: string | null;
    basePriceThb?: number;
    availableSizes?: JerseySize[];
  } = {};

  if (requireAll) {
    const normalizedId = normalizeProductPublicId(input.productId ?? "");
    if (!normalizedId || !isValidProductId(normalizedId)) {
      fieldErrors.productId =
        "Product ID must be 3–64 alphanumeric characters, underscores, or hyphens (starting with a letter or digit).";
    } else {
      validated.productId = normalizedId;
    }
  }

  if (requireAll || input.name !== undefined) {
    const trimmed = (input.name ?? "").trim();
    if (!trimmed) {
      fieldErrors.name = "Product name is required.";
    } else if (trimmed.length > MAX_PRODUCT_NAME_LENGTH) {
      fieldErrors.name = `Product name must be ${MAX_PRODUCT_NAME_LENGTH} characters or fewer.`;
    } else {
      validated.name = trimmed;
    }
  }

  if (requireAll || input.color !== undefined) {
    const trimmed = (input.color ?? "").trim();
    if (!trimmed) {
      fieldErrors.color = "Color is required.";
    } else if (trimmed.length > MAX_COLOR_LENGTH) {
      fieldErrors.color = `Color must be ${MAX_COLOR_LENGTH} characters or fewer.`;
    } else {
      validated.color = trimmed;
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

  if (requireAll || input.basePriceThb !== undefined) {
    const price = Number(input.basePriceThb);
    if (!Number.isSafeInteger(price) || price <= 0 || price > MAX_PRICE_THB) {
      fieldErrors.basePriceThb = `Base price must be a positive integer THB (1–${MAX_PRICE_THB}).`;
    } else {
      validated.basePriceThb = price;
    }
  }

  if (requireAll || input.availableSizes !== undefined) {
    const rawSizes = Array.isArray(input.availableSizes)
      ? input.availableSizes
      : [];
    const invalidSize = rawSizes.find((s) => !isJerseySize(s));
    const validSizes = sortAndDeduplicateSizes(rawSizes.filter(isJerseySize));

    if (invalidSize) {
      fieldErrors.availableSizes = `Unsupported size "${invalidSize}".`;
    } else if (validSizes.length === 0) {
      fieldErrors.availableSizes = "Select at least one available size (XS–10XL).";
    } else {
      validated.availableSizes = validSizes;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ValidationError(
      "Please check the highlighted product fields.",
      fieldErrors
    );
  }

  return validated;
}

export async function listAdminProductsForCollection(
  collectionId: string
): Promise<AdminProductRecord[]> {
  assertUuid(collectionId, "collection identifier");
  const context = await getAdminCollectionContext(collectionId);
  if (!context) {
    throw new NotFoundError("Collection not found.");
  }

  return listAdminProductsByCollection(collectionId);
}

export async function createAdminProduct(
  input: CreateProductInput
): Promise<AdminProductRecord> {
  assertUuid(input.collectionId, "collection identifier");
  const context = await getAdminCollectionContext(input.collectionId);
  if (!context) {
    throw new NotFoundError("Parent collection not found.");
  }

  const validated = validateProductFields(input, true);
  const sortOrder = await getNextProductSortOrder(context.collection.id);

  const created = await createProductRow({
    productId: validated.productId!,
    collectionId: context.collection.id,
    name: validated.name!,
    color: validated.color!,
    description: validated.description ?? null,
    basePriceThb: validated.basePriceThb!,
    availableSizes: validated.availableSizes!,
    coverImageUrl: null,
    active: input.active ?? false,
    sortOrder
  });

  invalidateProductCatalogCache({
    universitySlug: context.university.slug,
    collectionSlug: context.collection.slug,
    productIds: [created.productId]
  });

  return {
    ...created,
    images: []
  };
}

export async function updateAdminProduct(
  productUuid: string,
  input: UpdateProductInput
): Promise<AdminProductRecord> {
  assertUuid(productUuid, "product identifier");
  const existing = await getAdminProductByUuid(productUuid);
  if (!existing) {
    throw new NotFoundError("Product not found.");
  }

  const context = await getAdminCollectionContext(existing.collectionId);
  if (!context) {
    throw new NotFoundError("Parent collection not found.");
  }

  const validated = validateProductFields(input, false);
  const hasActive = typeof input.active === "boolean";

  if (
    validated.name === undefined &&
    validated.color === undefined &&
    validated.description === undefined &&
    validated.basePriceThb === undefined &&
    validated.availableSizes === undefined &&
    !hasActive
  ) {
    throw new ValidationError("No valid product fields were provided to update.");
  }

  const updated = await updateProductRow(productUuid, {
    ...(validated.name !== undefined ? { name: validated.name } : {}),
    ...(validated.color !== undefined ? { color: validated.color } : {}),
    ...(validated.description !== undefined
      ? { description: validated.description }
      : {}),
    ...(validated.basePriceThb !== undefined
      ? { basePriceThb: validated.basePriceThb }
      : {}),
    ...(validated.availableSizes !== undefined
      ? { availableSizes: validated.availableSizes }
      : {}),
    ...(hasActive ? { active: input.active } : {})
  });

  invalidateProductCatalogCache({
    universitySlug: context.university.slug,
    collectionSlug: context.collection.slug,
    productIds: [updated.productId]
  });

  return {
    ...updated,
    images: existing.images
  };
}

function buildUniqueDuplicateProductId(
  baseProductId: string,
  existingIds: ReadonlySet<string>
): string {
  const cleanBase = baseProductId.slice(0, 54).replace(/[-_]+$/, "");
  let candidate = `${cleanBase}-COPY`;
  let counter = 2;

  while (existingIds.has(candidate)) {
    const suffix = `-COPY-${counter}`;
    candidate = `${baseProductId
      .slice(0, 64 - suffix.length)
      .replace(/[-_]+$/, "")}${suffix}`;
    counter += 1;
  }

  return candidate;
}

/**
 * Duplicates a product into a new independent record (unique `productId`,
 * starts inactive as a safety default). Gallery URLs use safe reference-counted
 * reuse — every delete/replace path checks `kg_filter_unreferenced_media`
 * before removing any Blob object.
 */
export async function duplicateAdminProduct(
  productUuid: string
): Promise<AdminProductRecord> {
  assertUuid(productUuid, "product identifier");
  const existing = await getAdminProductByUuid(productUuid);
  if (!existing) {
    throw new NotFoundError("Product not found.");
  }

  const context = await getAdminCollectionContext(existing.collectionId);
  if (!context) {
    throw new NotFoundError("Parent collection not found.");
  }

  const basePrefix = existing.productId.slice(0, 54).replace(/[-_]+$/, "");
  const [existingIds, nextSortOrder] = await Promise.all([
    listExistingProductPublicIds(basePrefix),
    getNextProductSortOrder(context.collection.id)
  ]);

  const newProductId = buildUniqueDuplicateProductId(
    existing.productId,
    existingIds
  );
  const newName = `${existing.name} (Copy)`.slice(0, MAX_PRODUCT_NAME_LENGTH);

  const created = await createProductRow({
    productId: newProductId,
    collectionId: context.collection.id,
    name: newName,
    color: existing.color,
    description: existing.description,
    basePriceThb: existing.basePriceThb,
    availableSizes: existing.availableSizes,
    coverImageUrl: existing.images[0]?.imageUrl ?? existing.coverImageUrl,
    active: false,
    sortOrder: nextSortOrder
  });

  const copiedImages = await insertProductImagesRows(
    created.id,
    existing.images.map((img, idx) => ({
      imageUrl: img.imageUrl,
      sortOrder: idx
    }))
  );

  invalidateProductCatalogCache({
    universitySlug: context.university.slug,
    collectionSlug: context.collection.slug,
    productIds: [created.productId]
  });

  return {
    ...created,
    images: copiedImages
  };
}

export async function reorderAdminProducts(
  collectionId: string,
  orderedIds: readonly string[]
): Promise<AdminProductRecord[]> {
  assertUuid(collectionId, "collection identifier");
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw new ValidationError("Provide the complete ordered list of product IDs.");
  }

  const context = await getAdminCollectionContext(collectionId);
  if (!context) {
    throw new NotFoundError("Collection not found.");
  }

  const existing = await listAdminProductsByCollection(collectionId);
  const existingIds = new Set(existing.map((p) => p.id));
  const uniqueRequested = new Set(orderedIds);

  if (
    uniqueRequested.size !== orderedIds.length ||
    uniqueRequested.size !== existingIds.size ||
    orderedIds.some((id) => !existingIds.has(id))
  ) {
    throw new ValidationError(
      "Product reorder payload must match the exact current set of products in this collection."
    );
  }

  await updateProductSortOrders(collectionId, orderedIds);
  invalidateProductCatalogCache({
    universitySlug: context.university.slug,
    collectionSlug: context.collection.slug,
    productIds: existing.map((p) => p.productId)
  });

  return listAdminProductsByCollection(collectionId);
}

export async function deleteAdminProduct(
  productUuid: string
): Promise<DeleteProductCascadeResult & { mediaCleanup: MediaCleanupSummary }> {
  assertUuid(productUuid, "product identifier");
  const existing = await getAdminProductByUuid(productUuid);
  if (!existing) {
    throw new NotFoundError("Product not found.");
  }

  const context = await getAdminCollectionContext(existing.collectionId);
  const deleted = await deleteProductWithMediaCleanup(productUuid);
  if (!deleted) {
    throw new NotFoundError("Product not found.");
  }

  invalidateProductCatalogCache({
    universitySlug: context?.university.slug,
    collectionSlug: context?.collection.slug,
    productIds: [existing.productId]
  });

  return deleted;
}

export type BulkProductAction =
  | { type: "set_price"; basePriceThb: number }
  | { type: "set_active"; active: boolean };

/**
 * Validates parent collection scope and every target product UUID before
 * executing an atomic single-statement bulk update. Never silently skips or
 * mutates products outside the specified collection.
 */
export async function bulkUpdateAdminProducts(params: {
  collectionId: string;
  productIds: readonly string[];
  action: BulkProductAction;
}): Promise<{ updatedCount: number; products: AdminProductRecord[] }> {
  assertUuid(params.collectionId, "collection identifier");

  if (!Array.isArray(params.productIds) || params.productIds.length === 0) {
    throw new ValidationError("Select at least one product to update.");
  }

  const uniqueIds = Array.from(new Set(params.productIds));
  for (const id of uniqueIds) {
    assertUuid(id, "product identifier");
  }

  if (params.action.type === "set_price") {
    const price = Number(params.action.basePriceThb);
    if (!Number.isSafeInteger(price) || price <= 0 || price > MAX_PRICE_THB) {
      throw new ValidationError(
        `Bulk price must be a positive integer THB (1–${MAX_PRICE_THB}).`,
        {
          basePriceThb: `Bulk price must be a positive integer THB (1–${MAX_PRICE_THB}).`
        }
      );
    }
  } else if (
    params.action.type !== "set_active" ||
    typeof params.action.active !== "boolean"
  ) {
    throw new ValidationError("Unsupported bulk product action.");
  }

  const context = await getAdminCollectionContext(params.collectionId);
  if (!context) {
    throw new NotFoundError("Collection not found.");
  }

  const collectionProducts = await listAdminProductsByCollection(
    context.collection.id
  );
  const validIdsInCollection = new Set(collectionProducts.map((p) => p.id));
  const invalidTargets = uniqueIds.filter((id) => !validIdsInCollection.has(id));

  if (invalidTargets.length > 0) {
    throw new ValidationError(
      "One or more selected products do not belong to this collection."
    );
  }

  const updatedRows = await bulkUpdateProductsInCollection(
    context.collection.id,
    uniqueIds,
    params.action.type === "set_price"
      ? { basePriceThb: params.action.basePriceThb }
      : { active: params.action.active }
  );

  invalidateProductCatalogCache({
    universitySlug: context.university.slug,
    collectionSlug: context.collection.slug,
    productIds: updatedRows.map((row) => row.productId)
  });

  const refreshed = await listAdminProductsByCollection(context.collection.id);
  return {
    updatedCount: updatedRows.length,
    products: refreshed
  };
}

// ── Product Gallery Management (Single Unified Workflow) ────────────────────

export async function uploadProductGalleryImages(params: {
  productUuid: string;
  files: File[];
}): Promise<AdminProductRecord> {
  assertUuid(params.productUuid, "product identifier");
  if (params.files.length === 0) {
    throw new ValidationError("Select at least one image to upload.");
  }

  const existing = await getAdminProductByUuid(params.productUuid);
  if (!existing) {
    throw new NotFoundError("Product not found.");
  }

  if (
    existing.images.length + params.files.length >
    MAX_GALLERY_IMAGES_PER_PRODUCT
  ) {
    throw new ValidationError(
      `A product gallery can have at most ${MAX_GALLERY_IMAGES_PER_PRODUCT} images.`
    );
  }

  const context = await getAdminCollectionContext(existing.collectionId);
  const uploadedUrls: string[] = [];

  try {
    for (const file of params.files) {
      const optimized = await optimizeCatalogImage(file, "image");
      const uploaded = await uploadPublicMediaBuffer({
        namespace: "products",
        scopeId: existing.productId,
        buffer: optimized.buffer,
        mimeType: optimized.mimeType,
        extension: optimized.extension
      });
      uploadedUrls.push(uploaded.url);
    }

    const startOrder = existing.images.length;
    await insertProductImagesRows(
      existing.id,
      uploadedUrls.map((url, idx) => ({
        imageUrl: url,
        sortOrder: startOrder + idx
      }))
    );

    const fullOrderedUrls = [
      ...existing.images.map((img) => img.imageUrl),
      ...uploadedUrls
    ];
    await reorderProductImagesAtomic(existing.id, fullOrderedUrls);
  } catch (error) {
    for (const url of uploadedUrls) {
      await deletePublicMediaBestEffort(url);
    }
    throw error;
  }

  invalidateProductCatalogCache({
    universitySlug: context?.university.slug,
    collectionSlug: context?.collection.slug,
    productIds: [existing.productId]
  });

  const refreshed = await getAdminProductByUuid(existing.id);
  if (!refreshed) {
    throw new NotFoundError("Product not found.");
  }
  return refreshed;
}

export async function reorderProductGallery(params: {
  productUuid: string;
  orderedImageUrls: string[];
}): Promise<AdminProductRecord> {
  assertUuid(params.productUuid, "product identifier");
  const existing = await getAdminProductByUuid(params.productUuid);
  if (!existing) {
    throw new NotFoundError("Product not found.");
  }

  const context = await getAdminCollectionContext(existing.collectionId);
  await reorderProductImagesAtomic(existing.id, params.orderedImageUrls);

  invalidateProductCatalogCache({
    universitySlug: context?.university.slug,
    collectionSlug: context?.collection.slug,
    productIds: [existing.productId]
  });

  const refreshed = await getAdminProductByUuid(existing.id);
  if (!refreshed) {
    throw new NotFoundError("Product not found.");
  }
  return refreshed;
}

export async function replaceProductGalleryImage(params: {
  productUuid: string;
  imageId: string;
  file: File | null;
}): Promise<{ product: AdminProductRecord; replacedMediaCleaned: boolean }> {
  assertUuid(params.productUuid, "product identifier");
  assertUuid(params.imageId, "image identifier");

  const existing = await getAdminProductByUuid(params.productUuid);
  if (!existing) {
    throw new NotFoundError("Product not found.");
  }

  const targetImage = await getProductImageById(existing.id, params.imageId);
  if (!targetImage) {
    throw new NotFoundError("Gallery image not found.");
  }

  const context = await getAdminCollectionContext(existing.collectionId);
  const optimized = await optimizeCatalogImage(params.file, "image");
  const uploaded = await uploadPublicMediaBuffer({
    namespace: "products",
    scopeId: existing.productId,
    buffer: optimized.buffer,
    mimeType: optimized.mimeType,
    extension: optimized.extension
  });

  try {
    await updateProductImageUrl(existing.id, targetImage.id, uploaded.url);
    const updatedOrder = existing.images.map((img) =>
      img.id === targetImage.id ? uploaded.url : img.imageUrl
    );
    await reorderProductImagesAtomic(existing.id, updatedOrder);
  } catch (error) {
    await deletePublicMediaBestEffort(uploaded.url);
    throw error;
  }

  let replacedMediaCleaned = false;
  if (targetImage.imageUrl !== uploaded.url) {
    const safeToDelete = await filterUnreferencedMediaUrls([
      targetImage.imageUrl
    ]);
    for (const url of safeToDelete) {
      const cleanup = await deletePublicMediaBestEffort(url);
      if (cleanup.status === "deleted") {
        replacedMediaCleaned = true;
      }
    }
  }

  invalidateProductCatalogCache({
    universitySlug: context?.university.slug,
    collectionSlug: context?.collection.slug,
    productIds: [existing.productId]
  });

  const refreshed = await getAdminProductByUuid(existing.id);
  if (!refreshed) {
    throw new NotFoundError("Product not found.");
  }

  return { product: refreshed, replacedMediaCleaned };
}

export async function deleteProductGalleryImage(params: {
  productUuid: string;
  imageId: string;
}): Promise<{ product: AdminProductRecord; mediaCleaned: boolean }> {
  assertUuid(params.productUuid, "product identifier");
  assertUuid(params.imageId, "image identifier");

  const existing = await getAdminProductByUuid(params.productUuid);
  if (!existing) {
    throw new NotFoundError("Product not found.");
  }

  const context = await getAdminCollectionContext(existing.collectionId);
  const deletedRow = await deleteProductImageRow(existing.id, params.imageId);
  if (!deletedRow) {
    throw new NotFoundError("Gallery image not found.");
  }

  const remainingUrls = existing.images
    .filter((img) => img.id !== deletedRow.id)
    .map((img) => img.imageUrl);
  await reorderProductImagesAtomic(existing.id, remainingUrls);

  let mediaCleaned = false;
  const safeToDelete = await filterUnreferencedMediaUrls([deletedRow.imageUrl]);
  for (const url of safeToDelete) {
    const cleanup = await deletePublicMediaBestEffort(url);
    if (cleanup.status === "deleted") {
      mediaCleaned = true;
    }
  }

  invalidateProductCatalogCache({
    universitySlug: context?.university.slug,
    collectionSlug: context?.collection.slug,
    productIds: [existing.productId]
  });

  const refreshed = await getAdminProductByUuid(existing.id);
  if (!refreshed) {
    throw new NotFoundError("Product not found.");
  }

  return { product: refreshed, mediaCleaned };
}
