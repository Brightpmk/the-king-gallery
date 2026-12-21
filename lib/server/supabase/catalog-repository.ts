import "server-only";

import {
  DEFAULT_COLLECTION_COVER_DISPLAY,
  DEFAULT_HOMEPAGE_CAMPAIGN_DISPLAY,
  DEFAULT_PRODUCT_CARD_DISPLAY,
  resolveImageAspectRatio,
  resolveImageFitMode,
  resolveSizeSurchargeMap,
  type Collection,
  type PickupPoint,
  type Product,
  type ProductImage,
  type ProductWithGallery,
  type SizeSurchargeMap,
  type StoreSettings,
  type University
} from "@/lib/domain/catalog";
import { normalizeSizeGuide } from "@/lib/domain/size-guide";
import { isJerseySize, type JerseySize } from "@/lib/domain/sizes";
import {
  DatabaseError,
  NotFoundError,
  ValidationError,
  extractSafeDatabaseDiagnostics
} from "@/lib/server/errors";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";

type UniversityRow = {
  id: string;
  slug: string;
  name_th: string;
  name_en: string;
  logo_url: string | null;
  cover_image_url: string | null;
  homepage_campaign_enabled?: boolean | null;
  homepage_featured_collection_id?: string | null;
  homepage_campaign_image_url?: string | null;
  homepage_campaign_mobile_image_url?: string | null;
  homepage_campaign_image_aspect_ratio?: string | null;
  homepage_campaign_image_fit?: string | null;
  homepage_campaign_headline?: string | null;
  homepage_campaign_subtitle?: string | null;
  homepage_campaign_description?: string | null;
  homepage_campaign_cta_label?: string | null;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

type CollectionRow = {
  id: string;
  university_id: string;
  slug: string;
  name: string;
  description: string | null;
  cover_image_url: string | null;
  size_chart_image_url: string | null;
  size_guide?: unknown;
  cover_image_aspect_ratio?: string | null;
  cover_image_fit?: string | null;
  product_image_aspect_ratio?: string | null;
  product_image_fit?: string | null;
  default_price_thb: number;
  active: boolean;
  show_when_closed: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

type CollectionSizeSurchargeRow = {
  collection_id: string;
  size: string;
  surcharge_thb: number;
};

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

type PickupPointRow = {
  id: string;
  university_id: string;
  label: string;
  location_instructions: string;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

type StoreSettingsRow = {
  singleton_key: boolean;
  default_base_price_thb: number | null;
  default_size_surcharges_thb: Record<string, unknown> | null;
  shipping_first_item_thb: number;
  shipping_additional_item_thb: number;
  payment_qr_image_url: string | null;
  payment_payee_name: string | null;
  payment_account_label: string | null;
  payment_instructions: string | null;
  max_order_quantity: number | null;
  quantity_discount_enabled: boolean;
  quantity_discount_min_qty: number;
  quantity_discount_amount_thb: number;
  settings_version: number;
  updated_at: string;
};

function mapUniversity(row: UniversityRow): University {
  return {
    id: row.id,
    slug: row.slug,
    nameTh: row.name_th,
    nameEn: row.name_en,
    logoUrl: row.logo_url,
    coverImageUrl: row.cover_image_url,
    homepageCampaign: {
      enabled:
        typeof row.homepage_campaign_enabled === "boolean"
          ? row.homepage_campaign_enabled
          : true,
      featuredCollectionId: row.homepage_featured_collection_id ?? null,
      imageUrl: row.homepage_campaign_image_url ?? null,
      mobileImageUrl: row.homepage_campaign_mobile_image_url ?? null,
      imageAspectRatio: resolveImageAspectRatio(
        row.homepage_campaign_image_aspect_ratio,
        DEFAULT_HOMEPAGE_CAMPAIGN_DISPLAY.aspectRatio
      ),
      imageFit: resolveImageFitMode(
        row.homepage_campaign_image_fit,
        DEFAULT_HOMEPAGE_CAMPAIGN_DISPLAY.fit
      ),
      headline: row.homepage_campaign_headline ?? null,
      subtitle: row.homepage_campaign_subtitle ?? null,
      description: row.homepage_campaign_description ?? null,
      ctaLabel: row.homepage_campaign_cta_label ?? null
    },
    active: row.active,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapCollection(row: CollectionRow): Collection {
  return {
    id: row.id,
    universityId: row.university_id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    coverImageUrl: row.cover_image_url,
    sizeChartImageUrl: row.size_chart_image_url,
    sizeGuide: normalizeSizeGuide(row.size_guide),
    coverImageAspectRatio: resolveImageAspectRatio(
      row.cover_image_aspect_ratio,
      DEFAULT_COLLECTION_COVER_DISPLAY.aspectRatio
    ),
    coverImageFit: resolveImageFitMode(
      row.cover_image_fit,
      DEFAULT_COLLECTION_COVER_DISPLAY.fit
    ),
    productImageAspectRatio: resolveImageAspectRatio(
      row.product_image_aspect_ratio,
      DEFAULT_PRODUCT_CARD_DISPLAY.aspectRatio
    ),
    productImageFit: resolveImageFitMode(
      row.product_image_fit,
      DEFAULT_PRODUCT_CARD_DISPLAY.fit
    ),
    defaultPriceThb: row.default_price_thb,
    active: row.active,
    showWhenClosed: row.show_when_closed,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapProduct(row: ProductRow): Product {
  const validSizes: JerseySize[] = row.available_sizes.filter(isJerseySize);
  return {
    id: row.id,
    productId: row.product_id,
    collectionId: row.collection_id,
    name: row.name,
    color: row.color,
    description: row.description,
    basePriceThb: row.base_price_thb,
    availableSizes: validSizes,
    coverImageUrl: row.cover_image_url,
    active: row.active,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapProductImage(row: ProductImageRow): ProductImage {
  return {
    id: row.id,
    productUuid: row.product_uuid,
    imageUrl: row.image_url,
    sortOrder: row.sort_order,
    createdAt: row.created_at
  };
}

function mapPickupPoint(row: PickupPointRow): PickupPoint {
  return {
    id: row.id,
    universityId: row.university_id,
    label: row.label,
    locationInstructions: row.location_instructions,
    active: row.active,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapStoreSettings(row: StoreSettingsRow): StoreSettings {
  return {
    defaultBasePriceThb: row.default_base_price_thb,
    defaultSizeSurchargesThb: resolveSizeSurchargeMap(
      row.default_size_surcharges_thb
    ),
    shippingRates: {
      firstItemThb: row.shipping_first_item_thb,
      additionalItemThb: row.shipping_additional_item_thb
    },
    paymentQrImageUrl: row.payment_qr_image_url,
    paymentPayeeName: row.payment_payee_name,
    paymentAccountLabel: row.payment_account_label,
    paymentInstructions: row.payment_instructions,
    maxOrderQuantity: row.max_order_quantity,
    quantityDiscount: {
      enabled: row.quantity_discount_enabled,
      minQuantity: row.quantity_discount_min_qty,
      fixedDiscountThb: row.quantity_discount_amount_thb
    },
    settingsVersion: row.settings_version,
    updatedAt: row.updated_at
  };
}

function throwCatalogDbError(error: unknown, operation: string): never {
  console.error("Catalog repository error", extractSafeDatabaseDiagnostics(error, operation));
  throw new DatabaseError("Unable to load catalog data right now.", error);
}

// ── Universities ────────────────────────────────────────────────────────────

export async function listUniversities(
  options: { activeOnly?: boolean } = {}
): Promise<University[]> {
  const client = getSupabaseServiceClient();
  let query = client
    .from("universities")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (options.activeOnly) {
    query = query.eq("active", true);
  }

  const { data, error } = await query;
  if (error) {
    throwCatalogDbError(error, "list-universities");
  }

  return ((data ?? []) as UniversityRow[]).map(mapUniversity);
}

export async function getUniversityBySlug(slug: string): Promise<University | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("universities")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (error) {
    throwCatalogDbError(error, "get-university-by-slug");
  }

  return data ? mapUniversity(data as UniversityRow) : null;
}

export async function getUniversityById(id: string): Promise<University | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("universities")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throwCatalogDbError(error, "get-university-by-id");
  }

  return data ? mapUniversity(data as UniversityRow) : null;
}

// ── Collections & Size Surcharges ───────────────────────────────────────────

export async function listCollectionsByUniversity(
  universityId: string,
  options: { activeOnly?: boolean } = {}
): Promise<Collection[]> {
  const client = getSupabaseServiceClient();
  let query = client
    .from("collections")
    .select("*")
    .eq("university_id", universityId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (options.activeOnly) {
    query = query.eq("active", true);
  }

  const { data, error } = await query;
  if (error) {
    throwCatalogDbError(error, "list-collections-by-university");
  }

  return ((data ?? []) as CollectionRow[]).map(mapCollection);
}

export async function listCollectionsByUniversityIds(
  universityIds: readonly string[]
): Promise<Collection[]> {
  const uniqueIds = Array.from(new Set(universityIds));
  if (uniqueIds.length === 0) {
    return [];
  }

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select("*")
    .in("university_id", uniqueIds)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throwCatalogDbError(error, "list-collections-by-university-ids");
  }

  return ((data ?? []) as CollectionRow[]).map(mapCollection);
}

export async function listCollectionsBySlug(
  collectionSlug: string
): Promise<Collection[]> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select("*")
    .eq("slug", collectionSlug)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throwCatalogDbError(error, "list-collections-by-slug");
  }

  return ((data ?? []) as CollectionRow[]).map(mapCollection);
}

export async function getCollectionBySlug(
  universityId: string,
  collectionSlug: string
): Promise<Collection | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select("*")
    .eq("university_id", universityId)
    .eq("slug", collectionSlug)
    .maybeSingle();

  if (error) {
    throwCatalogDbError(error, "get-collection-by-slug");
  }

  return data ? mapCollection(data as CollectionRow) : null;
}

export async function getCollectionsByIds(
  collectionIds: readonly string[]
): Promise<Map<string, Collection>> {
  const uniqueIds = Array.from(new Set(collectionIds));
  const result = new Map<string, Collection>();
  if (uniqueIds.length === 0) {
    return result;
  }

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select("*")
    .in("id", uniqueIds);

  if (error) {
    throwCatalogDbError(error, "get-collections-by-ids");
  }

  for (const row of (data ?? []) as CollectionRow[]) {
    result.set(row.id, mapCollection(row));
  }
  return result;
}

export async function getSizeSurchargesByCollectionIds(
  collectionIds: readonly string[]
): Promise<Map<string, SizeSurchargeMap>> {
  const uniqueIds = Array.from(new Set(collectionIds));
  const result = new Map<string, SizeSurchargeMap>();
  if (uniqueIds.length === 0) {
    return result;
  }

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collection_size_surcharges")
    .select("collection_id, size, surcharge_thb")
    .in("collection_id", uniqueIds);

  if (error) {
    throwCatalogDbError(error, "get-collection-size-surcharges");
  }

  const grouped = new Map<string, Array<{ size: string; surchargeThb: number }>>();
  for (const row of (data ?? []) as CollectionSizeSurchargeRow[]) {
    const list = grouped.get(row.collection_id) ?? [];
    list.push({ size: row.size, surchargeThb: row.surcharge_thb });
    grouped.set(row.collection_id, list);
  }

  for (const collectionId of uniqueIds) {
    result.set(collectionId, resolveSizeSurchargeMap(grouped.get(collectionId)));
  }

  return result;
}

// ── Products & Gallery ──────────────────────────────────────────────────────

export async function listProductsByCollection(
  collectionId: string,
  options: { activeOnly?: boolean } = {}
): Promise<Product[]> {
  const client = getSupabaseServiceClient();
  let query = client
    .from("products")
    .select("*")
    .eq("collection_id", collectionId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (options.activeOnly) {
    query = query.eq("active", true);
  }

  const { data, error } = await query;
  if (error) {
    throwCatalogDbError(error, "list-products-by-collection");
  }

  return ((data ?? []) as ProductRow[]).map(mapProduct);
}

export async function listProductsByCollectionIds(
  collectionIds: readonly string[],
  options: { activeOnly?: boolean } = {}
): Promise<Product[]> {
  const uniqueIds = Array.from(new Set(collectionIds));
  if (uniqueIds.length === 0) {
    return [];
  }

  const client = getSupabaseServiceClient();
  let query = client
    .from("products")
    .select("*")
    .in("collection_id", uniqueIds)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (options.activeOnly) {
    query = query.eq("active", true);
  }

  const { data, error } = await query;
  if (error) {
    throwCatalogDbError(error, "list-products-by-collection-ids");
  }

  return ((data ?? []) as ProductRow[]).map(mapProduct);
}

export async function listProductImagesByProductUuids(
  productUuids: readonly string[]
): Promise<Map<string, ProductImage[]>> {
  const uniqueIds = Array.from(new Set(productUuids));
  const result = new Map<string, ProductImage[]>();
  if (uniqueIds.length === 0) {
    return result;
  }

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("product_images")
    .select("id, product_uuid, image_url, sort_order, created_at")
    .in("product_uuid", uniqueIds)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    throwCatalogDbError(error, "list-product-images-by-product-uuids");
  }

  for (const row of (data ?? []) as ProductImageRow[]) {
    const mapped = mapProductImage(row);
    const list = result.get(mapped.productUuid) ?? [];
    list.push(mapped);
    result.set(mapped.productUuid, list);
  }

  return result;
}

export async function getProductByPublicId(
  productId: string
): Promise<ProductWithGallery | null> {
  const client = getSupabaseServiceClient();
  const { data: productRow, error: productError } = await client
    .from("products")
    .select("*")
    .eq("product_id", productId)
    .maybeSingle();

  if (productError) {
    throwCatalogDbError(productError, "get-product-by-public-id");
  }

  if (!productRow) {
    return null;
  }

  const product = mapProduct(productRow as ProductRow);
  const { data: imageRows, error: imageError } = await client
    .from("product_images")
    .select("id, product_uuid, image_url, sort_order, created_at")
    .eq("product_uuid", product.id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (imageError) {
    throwCatalogDbError(imageError, "get-product-images");
  }

  return {
    ...product,
    images: ((imageRows ?? []) as ProductImageRow[]).map(mapProductImage)
  };
}

export async function getProductsByPublicIds(
  productIds: readonly string[]
): Promise<Map<string, Product>> {
  const uniqueIds = Array.from(new Set(productIds));
  const result = new Map<string, Product>();
  if (uniqueIds.length === 0) {
    return result;
  }

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("products")
    .select("*")
    .in("product_id", uniqueIds);

  if (error) {
    throwCatalogDbError(error, "get-products-by-public-ids");
  }

  for (const row of (data ?? []) as ProductRow[]) {
    const mapped = mapProduct(row);
    result.set(mapped.productId, mapped);
  }

  return result;
}

type ProductWithEmbeddedCollectionRow = ProductRow & {
  collection?:
    | (CollectionRow & {
        collection_size_surcharges?: CollectionSizeSurchargeRow[] | null;
      })
    | Array<
        CollectionRow & {
          collection_size_surcharges?: CollectionSizeSurchargeRow[] | null;
        }
      >
    | null;
};

export type OrderCatalogLookupResult = {
  productsByPublicId: Map<string, Product>;
  collectionsById: Map<string, Collection>;
  surchargesByCollectionId: Map<string, SizeSurchargeMap>;
};

/**
 * Fetches requested products along with their parent collections and collection
 * size surcharges in a single PostgREST embedded-join round trip for low-latency
 * authoritative checkout validation.
 */
export async function getOrderCatalogProductsByPublicIds(
  productIds: readonly string[]
): Promise<OrderCatalogLookupResult> {
  const uniqueIds = Array.from(new Set(productIds));
  const productsByPublicId = new Map<string, Product>();
  const collectionsById = new Map<string, Collection>();
  const surchargesByCollectionId = new Map<string, SizeSurchargeMap>();

  if (uniqueIds.length === 0) {
    return {
      productsByPublicId,
      collectionsById,
      surchargesByCollectionId
    };
  }

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("products")
    .select(
      "*, collection:collections(*, collection_size_surcharges(collection_id, size, surcharge_thb))"
    )
    .in("product_id", uniqueIds);

  if (error) {
    throwCatalogDbError(error, "get-order-catalog-products-by-public-ids");
  }

  for (const row of (data ?? []) as unknown as ProductWithEmbeddedCollectionRow[]) {
    const mappedProduct = mapProduct(row);
    productsByPublicId.set(mappedProduct.productId, mappedProduct);

    const embeddedCollection = Array.isArray(row.collection)
      ? row.collection[0]
      : row.collection;

    if (embeddedCollection && !collectionsById.has(embeddedCollection.id)) {
      collectionsById.set(
        embeddedCollection.id,
        mapCollection(embeddedCollection)
      );

      const surchargeEntries = (
        embeddedCollection.collection_size_surcharges ?? []
      ).map((s) => ({
        size: s.size,
        surchargeThb: s.surcharge_thb
      }));
      surchargesByCollectionId.set(
        embeddedCollection.id,
        resolveSizeSurchargeMap(surchargeEntries)
      );
    }
  }

  return {
    productsByPublicId,
    collectionsById,
    surchargesByCollectionId
  };
}

export async function reorderProductImagesAtomic(
  productUuid: string,
  orderedImageUrls: string[]
): Promise<void> {
  const client = getSupabaseServiceClient();
  const { error } = await client.rpc("set_product_image_order", {
    p_product_uuid: productUuid,
    p_image_urls: orderedImageUrls
  });

  if (error) {
    if (error.code === "P0002") {
      throw new NotFoundError("Product not found.");
    }
    if (error.code === "22023") {
      throw new ValidationError(
        "Image reorder list must match the exact current product gallery."
      );
    }
    throwCatalogDbError(error, "set-product-image-order");
  }
}

// ── Pickup Points & Store Settings ──────────────────────────────────────────

export async function listPickupPointsByUniversity(
  universityId: string,
  options: { activeOnly?: boolean } = {}
): Promise<PickupPoint[]> {
  const client = getSupabaseServiceClient();
  let query = client
    .from("pickup_points")
    .select("*")
    .eq("university_id", universityId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (options.activeOnly) {
    query = query.eq("active", true);
  }

  const { data, error } = await query;
  if (error) {
    throwCatalogDbError(error, "list-pickup-points-by-university");
  }

  return ((data ?? []) as PickupPointRow[]).map(mapPickupPoint);
}

export async function getPickupPointById(
  pickupPointId: string
): Promise<PickupPoint | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("pickup_points")
    .select("*")
    .eq("id", pickupPointId)
    .maybeSingle();

  if (error) {
    throwCatalogDbError(error, "get-pickup-point-by-id");
  }

  return data ? mapPickupPoint(data as PickupPointRow) : null;
}

export async function getStoreSettings(): Promise<StoreSettings> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("store_settings")
    .select("*")
    .eq("singleton_key", true)
    .single();

  if (error || !data) {
    throwCatalogDbError(error ?? new Error("Missing store_settings"), "get-store-settings");
  }

  return mapStoreSettings(data as StoreSettingsRow);
}

// ── Reference-Safe Transactional Catalog Cascade Deletes ────────────────────

export type DeleteUniversityCascadeResult = {
  deletedUniversityId: string;
  deletedCollectionCount: number;
  deletedProductCount: number;
  deletedPickupPointCount: number;
  cleanupMediaUrls: string[];
};

export async function deleteUniversityCascadeAtomic(
  universityId: string
): Promise<DeleteUniversityCascadeResult | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client.rpc("delete_university_cascade", {
    p_university_id: universityId
  });

  if (error) {
    throwCatalogDbError(error, "delete-university-cascade");
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return null;
  }

  return {
    deletedUniversityId: String(row.deleted_university_id),
    deletedCollectionCount: Number(row.deleted_collection_count ?? 0),
    deletedProductCount: Number(row.deleted_product_count ?? 0),
    deletedPickupPointCount: Number(row.deleted_pickup_point_count ?? 0),
    cleanupMediaUrls: Array.isArray(row.cleanup_media_urls)
      ? row.cleanup_media_urls.filter((u: unknown): u is string => typeof u === "string")
      : []
  };
}

export type DeleteCollectionCascadeResult = {
  deletedCollectionId: string;
  deletedProductCount: number;
  cleanupMediaUrls: string[];
};

export async function deleteCollectionCascadeAtomic(
  collectionId: string
): Promise<DeleteCollectionCascadeResult | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client.rpc("delete_collection_cascade", {
    p_collection_id: collectionId
  });

  if (error) {
    throwCatalogDbError(error, "delete-collection-cascade");
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return null;
  }

  return {
    deletedCollectionId: String(row.deleted_collection_id),
    deletedProductCount: Number(row.deleted_product_count ?? 0),
    cleanupMediaUrls: Array.isArray(row.cleanup_media_urls)
      ? row.cleanup_media_urls.filter((u: unknown): u is string => typeof u === "string")
      : []
  };
}

export type DeleteProductCascadeResult = {
  deletedProductUuid: string;
  deletedProductId: string;
  cleanupMediaUrls: string[];
};

export async function deleteProductCascadeAtomic(
  productUuid: string
): Promise<DeleteProductCascadeResult | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client.rpc("delete_product_cascade", {
    p_product_uuid: productUuid
  });

  if (error) {
    throwCatalogDbError(error, "delete-product-cascade");
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return null;
  }

  return {
    deletedProductUuid: String(row.deleted_product_uuid),
    deletedProductId: String(row.deleted_product_id),
    cleanupMediaUrls: Array.isArray(row.cleanup_media_urls)
      ? row.cleanup_media_urls.filter((u: unknown): u is string => typeof u === "string")
      : []
  };
}
