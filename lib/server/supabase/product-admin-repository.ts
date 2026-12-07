import "server-only";

import type { Product, ProductImage } from "@/lib/domain/catalog";
import { isJerseySize, type JerseySize } from "@/lib/domain/sizes";
import {
  ConflictError,
  DatabaseError,
  NotFoundError,
  ValidationError,
  extractSafeDatabaseDiagnostics
} from "@/lib/server/errors";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";

type ProductRow = {
  id: string;
  product_id: string;
  collection_id: string;
  name: string;
  color: string;
  description: string | null;
  base_price_thb: number;
  available_sizes: string[];
  cover_image_url: string | null;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

type ProductImageRow = {
  id: string;
  product_uuid: string;
  image_url: string;
  sort_order: number;
  created_at: string;
};

export type AdminProductRecord = Product & {
  images: ProductImage[];
};

export type CreateProductRowInput = {
  productId: string;
  collectionId: string;
  name: string;
  color: string;
  description: string | null;
  basePriceThb: number;
  availableSizes: JerseySize[];
  coverImageUrl?: string | null;
  active: boolean;
  sortOrder: number;
};

export type UpdateProductRowInput = {
  name?: string;
  color?: string;
  description?: string | null;
  basePriceThb?: number;
  availableSizes?: JerseySize[];
  coverImageUrl?: string | null;
  active?: boolean;
  sortOrder?: number;
};

function mapProductRow(row: ProductRow): Product {
  return {
    id: row.id,
    productId: row.product_id,
    collectionId: row.collection_id,
    name: row.name,
    color: row.color,
    description: row.description,
    basePriceThb: row.base_price_thb,
    availableSizes: row.available_sizes.filter(isJerseySize),
    coverImageUrl: row.cover_image_url,
    active: row.active,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapProductImageRow(row: ProductImageRow): ProductImage {
  return {
    id: row.id,
    productUuid: row.product_uuid,
    imageUrl: row.image_url,
    sortOrder: row.sort_order,
    createdAt: row.created_at
  };
}

function handleProductDbError(error: unknown, operation: string): never {
  const diagnostics = extractSafeDatabaseDiagnostics(error, operation);
  console.error("Product admin repository error", diagnostics);

  if (diagnostics.code === "23505") {
    throw new ConflictError("A product with this Product ID already exists.");
  }
  if (diagnostics.code === "23503") {
    throw new NotFoundError("Parent collection not found.");
  }
  if (diagnostics.code === "23514" || diagnostics.code === "22P02") {
    throw new ValidationError("Product values failed database validation.");
  }

  throw new DatabaseError(
    "Unable to complete product operation right now.",
    error
  );
}

type ProductWithImagesRow = ProductRow & {
  product_images?: ProductImageRow[] | null;
};

type ProductWithContextRow = ProductWithImagesRow & {
  collections:
    | {
        id: string;
        slug: string;
        university_id: string;
        universities:
          | { id: string; slug: string }
          | Array<{ id: string; slug: string }>
          | null;
      }
    | Array<{
        id: string;
        slug: string;
        university_id: string;
        universities:
          | { id: string; slug: string }
          | Array<{ id: string; slug: string }>
          | null;
      }>
    | null;
};

export type AdminProductWithSlugContext = {
  product: AdminProductRecord;
  collectionSlug: string;
  universitySlug: string;
};

function mapEmbeddedProductImages(
  rows: ProductImageRow[] | null | undefined
): ProductImage[] {
  if (!Array.isArray(rows) || rows.length === 0) {
    return [];
  }
  return [...rows]
    .sort(
      (a, b) =>
        a.sort_order - b.sort_order ||
        a.created_at.localeCompare(b.created_at) ||
        a.id.localeCompare(b.id)
    )
    .map(mapProductImageRow);
}

export async function listAdminProductsByCollection(
  collectionId: string
): Promise<AdminProductRecord[]> {
  const client = getSupabaseServiceClient();
  const { data: productRows, error: prodErr } = await client
    .from("products")
    .select(
      "*, product_images(id, product_uuid, image_url, sort_order, created_at)"
    )
    .eq("collection_id", collectionId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (prodErr) {
    handleProductDbError(prodErr, "list-admin-products");
  }

  return ((productRows ?? []) as unknown as ProductWithImagesRow[]).map(
    (row) => ({
      ...mapProductRow(row),
      images: mapEmbeddedProductImages(row.product_images)
    })
  );
}

export async function getAdminProductByUuid(
  productUuid: string
): Promise<AdminProductRecord | null> {
  const client = getSupabaseServiceClient();
  const { data: row, error } = await client
    .from("products")
    .select(
      "*, product_images(id, product_uuid, image_url, sort_order, created_at)"
    )
    .eq("id", productUuid)
    .maybeSingle();

  if (error) {
    handleProductDbError(error, "get-admin-product-by-uuid");
  }
  if (!row) {
    return null;
  }

  const typed = row as unknown as ProductWithImagesRow;
  return {
    ...mapProductRow(typed),
    images: mapEmbeddedProductImages(typed.product_images)
  };
}

/**
 * Loads a product alongside its ordered gallery and parent collection/university
 * slugs in one single PostgREST query for fast mutations and cache invalidation.
 */
export async function getAdminProductWithSlugContext(
  productUuid: string
): Promise<AdminProductWithSlugContext | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("products")
    .select(
      "*, product_images(id, product_uuid, image_url, sort_order, created_at), collections!inner(id, slug, university_id, universities!inner(id, slug))"
    )
    .eq("id", productUuid)
    .maybeSingle();

  if (error) {
    handleProductDbError(error, "get-admin-product-with-context");
  }
  if (!data) {
    return null;
  }

  const row = data as unknown as ProductWithContextRow;
  const col = Array.isArray(row.collections)
    ? row.collections[0]
    : row.collections;
  const uni = col
    ? Array.isArray(col.universities)
      ? col.universities[0]
      : col.universities
    : null;
  if (!col || !uni) {
    return null;
  }

  return {
    product: {
      ...mapProductRow(row),
      images: mapEmbeddedProductImages(row.product_images)
    },
    collectionSlug: col.slug,
    universitySlug: uni.slug
  };
}

export async function getNextProductSortOrder(
  collectionId: string
): Promise<number> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("products")
    .select("sort_order")
    .eq("collection_id", collectionId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    handleProductDbError(error, "get-next-product-sort-order");
  }

  const maxOrder = (data as { sort_order?: number } | null)?.sort_order;
  return typeof maxOrder === "number" ? maxOrder + 1 : 0;
}

export async function createProductRow(
  input: CreateProductRowInput
): Promise<Product> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("products")
    .insert({
      product_id: input.productId,
      collection_id: input.collectionId,
      name: input.name,
      color: input.color,
      description: input.description,
      base_price_thb: input.basePriceThb,
      available_sizes: input.availableSizes,
      cover_image_url: input.coverImageUrl ?? null,
      active: input.active,
      sort_order: input.sortOrder
    })
    .select("*")
    .single();

  if (error || !data) {
    handleProductDbError(
      error ?? new Error("Insert returned no row"),
      "create-product"
    );
  }

  return mapProductRow(data as ProductRow);
}

export async function updateProductRow(
  productUuid: string,
  patch: UpdateProductRowInput
): Promise<Product> {
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.color !== undefined) payload.color = patch.color;
  if (patch.description !== undefined) payload.description = patch.description;
  if (patch.basePriceThb !== undefined) {
    payload.base_price_thb = patch.basePriceThb;
  }
  if (patch.availableSizes !== undefined) {
    payload.available_sizes = patch.availableSizes;
  }
  if (patch.coverImageUrl !== undefined) {
    payload.cover_image_url = patch.coverImageUrl;
  }
  if (patch.active !== undefined) payload.active = patch.active;
  if (patch.sortOrder !== undefined) payload.sort_order = patch.sortOrder;

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("products")
    .update(payload)
    .eq("id", productUuid)
    .select("*")
    .maybeSingle();

  if (error) {
    handleProductDbError(error, "update-product");
  }
  if (!data) {
    throw new NotFoundError("Product not found.");
  }

  return mapProductRow(data as ProductRow);
}

export async function updateProductSortOrders(
  collectionId: string,
  orderedUuids: readonly string[],
  currentSortOrderById?: ReadonlyMap<string, number>
): Promise<void> {
  const client = getSupabaseServiceClient();
  const updates: Array<Promise<void>> = [];

  for (let index = 0; index < orderedUuids.length; index += 1) {
    const id = orderedUuids[index];
    if (!id) continue;
    if (currentSortOrderById && currentSortOrderById.get(id) === index) {
      continue;
    }
    updates.push(
      (async () => {
        const { error } = await client
          .from("products")
          .update({ sort_order: index })
          .eq("id", id)
          .eq("collection_id", collectionId);

        if (error) {
          handleProductDbError(error, "reorder-products");
        }
      })()
    );
  }

  if (updates.length > 0) {
    await Promise.all(updates);
  }
}

/**
 * Atomically updates a validated set of products within a single collection
 * in one SQL UPDATE statement. Returns updated product public IDs.
 */
export async function bulkUpdateProductsInCollection(
  collectionId: string,
  productUuids: readonly string[],
  patch: { basePriceThb?: number; active?: boolean }
): Promise<Array<{ id: string; productId: string }>> {
  const payload: Record<string, unknown> = {};
  if (patch.basePriceThb !== undefined) {
    payload.base_price_thb = patch.basePriceThb;
  }
  if (patch.active !== undefined) {
    payload.active = patch.active;
  }

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("products")
    .update(payload)
    .eq("collection_id", collectionId)
    .in("id", [...productUuids])
    .select("id, product_id");

  if (error) {
    handleProductDbError(error, "bulk-update-products");
  }

  return ((data ?? []) as Array<{ id: string; product_id: string }>).map(
    (row) => ({
      id: row.id,
      productId: row.product_id
    })
  );
}

export async function listExistingProductPublicIds(
  prefix: string
): Promise<Set<string>> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("products")
    .select("product_id")
    .ilike("product_id", `${prefix}%`);

  if (error) {
    handleProductDbError(error, "list-product-public-ids");
  }

  return new Set(
    ((data ?? []) as Array<{ product_id: string }>).map((row) => row.product_id)
  );
}

export async function insertProductImagesRows(
  productUuid: string,
  entries: ReadonlyArray<{ imageUrl: string; sortOrder: number }>
): Promise<ProductImage[]> {
  if (entries.length === 0) {
    return [];
  }

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("product_images")
    .insert(
      entries.map((entry) => ({
        product_uuid: productUuid,
        image_url: entry.imageUrl,
        sort_order: entry.sortOrder
      }))
    )
    .select("id, product_uuid, image_url, sort_order, created_at");

  if (error) {
    handleProductDbError(error, "insert-product-images");
  }

  return ((data ?? []) as ProductImageRow[]).map(mapProductImageRow);
}

export async function getProductImageById(
  productUuid: string,
  imageId: string
): Promise<ProductImage | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("product_images")
    .select("id, product_uuid, image_url, sort_order, created_at")
    .eq("product_uuid", productUuid)
    .eq("id", imageId)
    .maybeSingle();

  if (error) {
    handleProductDbError(error, "get-product-image-by-id");
  }

  return data ? mapProductImageRow(data as ProductImageRow) : null;
}

export async function updateProductImageUrl(
  productUuid: string,
  imageId: string,
  imageUrl: string
): Promise<ProductImage> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("product_images")
    .update({ image_url: imageUrl })
    .eq("product_uuid", productUuid)
    .eq("id", imageId)
    .select("id, product_uuid, image_url, sort_order, created_at")
    .maybeSingle();

  if (error) {
    handleProductDbError(error, "update-product-image-url");
  }
  if (!data) {
    throw new NotFoundError("Product image not found.");
  }

  return mapProductImageRow(data as ProductImageRow);
}

export async function deleteProductImageRow(
  productUuid: string,
  imageId: string
): Promise<ProductImage | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("product_images")
    .delete()
    .eq("product_uuid", productUuid)
    .eq("id", imageId)
    .select("id, product_uuid, image_url, sort_order, created_at")
    .maybeSingle();

  if (error) {
    handleProductDbError(error, "delete-product-image-row");
  }

  return data ? mapProductImageRow(data as ProductImageRow) : null;
}
