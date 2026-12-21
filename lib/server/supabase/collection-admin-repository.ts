import "server-only";

import {
  DEFAULT_COLLECTION_COVER_DISPLAY,
  DEFAULT_HOMEPAGE_CAMPAIGN_DISPLAY,
  DEFAULT_PRODUCT_CARD_DISPLAY,
  resolveImageAspectRatio,
  resolveImageFitMode,
  resolveSizeSurchargeMap,
  type Collection,
  type ImageAspectRatio,
  type ImageFitMode,
  type SizeSurchargeMap,
  type University
} from "@/lib/domain/catalog";
import {
  normalizeSizeGuide,
  type CollectionSizeGuide
} from "@/lib/domain/size-guide";
import { JERSEY_SIZES } from "@/lib/domain/sizes";
import {
  ConflictError,
  DatabaseError,
  NotFoundError,
  ValidationError,
  extractSafeDatabaseDiagnostics
} from "@/lib/server/errors";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";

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

export type AdminCollectionRecord = Collection & {
  sizeSurcharges: SizeSurchargeMap;
  productCount: number;
  sampleProductImageUrl: string | null;
};

export type AdminCollectionContext = {
  university: University;
  collection: AdminCollectionRecord;
};

export type CreateCollectionRowInput = {
  universityId: string;
  slug: string;
  name: string;
  description: string | null;
  coverImageUrl?: string | null;
  sizeChartImageUrl?: string | null;
  sizeGuide?: CollectionSizeGuide | null;
  coverImageAspectRatio: ImageAspectRatio;
  coverImageFit: ImageFitMode;
  productImageAspectRatio: ImageAspectRatio;
  productImageFit: ImageFitMode;
  defaultPriceThb: number;
  active: boolean;
  showWhenClosed: boolean;
  sortOrder: number;
};

export type UpdateCollectionRowInput = {
  slug?: string;
  name?: string;
  description?: string | null;
  coverImageUrl?: string | null;
  sizeChartImageUrl?: string | null;
  sizeGuide?: CollectionSizeGuide | null;
  coverImageAspectRatio?: ImageAspectRatio;
  coverImageFit?: ImageFitMode;
  productImageAspectRatio?: ImageAspectRatio;
  productImageFit?: ImageFitMode;
  defaultPriceThb?: number;
  active?: boolean;
  showWhenClosed?: boolean;
  sortOrder?: number;
};

function mapCollectionRow(row: CollectionRow): Collection {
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

function handleCollectionDbError(error: unknown, operation: string): never {
  const diagnostics = extractSafeDatabaseDiagnostics(error, operation);
  console.error("Collection admin repository error", diagnostics);

  if (diagnostics.code === "23505") {
    throw new ConflictError(
      "A collection with this slug already exists in this university."
    );
  }
  if (diagnostics.code === "23503") {
    throw new NotFoundError("Parent university not found.");
  }
  if (diagnostics.code === "23514" || diagnostics.code === "22P02") {
    throw new ValidationError("Collection values failed database validation.");
  }
  if (diagnostics.code === "42703" || diagnostics.code === "PGRST204") {
    throw new DatabaseError(
      "Database migration 20261221000100_size_guide_and_homepage_campaigns.sql must be applied before saving structured Size Guide data.",
      error
    );
  }

  throw new DatabaseError(
    "Unable to complete collection operation right now.",
    error
  );
}

type EmbeddedSurchargeRow = {
  size: string;
  surcharge_thb: number;
};

type EmbeddedCountRow = {
  count: number;
};

type EmbeddedUniversityRow = {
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

type EmbeddedProductSummaryRow = {
  id?: string;
  cover_image_url?: string | null;
  sort_order?: number;
  count?: number;
};

type CollectionWithDetailsRow = CollectionRow & {
  collection_size_surcharges?: EmbeddedSurchargeRow[] | null;
  products?: EmbeddedProductSummaryRow[] | null;
};

type CollectionWithContextRow = CollectionWithDetailsRow & {
  universities: EmbeddedUniversityRow | EmbeddedUniversityRow[] | null;
};

export type AdminCollectionSlugContext = {
  collectionId: string;
  collectionSlug: string;
  universityId: string;
  universitySlug: string;
};

export type AdminProductsIndexGroup = {
  university: {
    id: string;
    slug: string;
    nameTh: string;
    nameEn: string;
  };
  collections: Array<{
    id: string;
    name: string;
    defaultPriceThb: number;
    productCount: number;
  }>;
};

function mapEmbeddedSurcharges(
  rows: EmbeddedSurchargeRow[] | null | undefined
): SizeSurchargeMap {
  if (!Array.isArray(rows) || rows.length === 0) {
    return resolveSizeSurchargeMap(null);
  }
  const raw: Record<string, number> = {};
  for (const row of rows) {
    raw[row.size] = row.surcharge_thb;
  }
  return resolveSizeSurchargeMap(raw);
}

function mapEmbeddedUniversity(row: EmbeddedUniversityRow): University {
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

function mapCollectionWithDetailsRow(
  row: CollectionWithDetailsRow
): AdminCollectionRecord {
  const embeddedProducts = Array.isArray(row.products) ? row.products : [];
  let productCount = 0;
  let sampleProductImageUrl: string | null = null;

  if (
    embeddedProducts.length === 1 &&
    typeof embeddedProducts[0]?.count === "number" &&
    embeddedProducts[0]?.id === undefined
  ) {
    productCount = embeddedProducts[0].count;
  } else {
    productCount = embeddedProducts.length;
    const sortedWithImages = embeddedProducts
      .filter(
        (p): p is EmbeddedProductSummaryRow & { cover_image_url: string } =>
          typeof p.cover_image_url === "string" && p.cover_image_url.length > 0
      )
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    sampleProductImageUrl = sortedWithImages[0]?.cover_image_url ?? null;
  }

  return {
    ...mapCollectionRow(row),
    sizeSurcharges: mapEmbeddedSurcharges(row.collection_size_surcharges),
    productCount,
    sampleProductImageUrl
  };
}

export async function listAdminCollectionsByUniversity(
  universityId: string
): Promise<AdminCollectionRecord[]> {
  const client = getSupabaseServiceClient();
  const { data: collectionRows, error: colErr } = await client
    .from("collections")
    .select(
      "*, collection_size_surcharges(size, surcharge_thb), products(id, cover_image_url, sort_order)"
    )
    .eq("university_id", universityId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (colErr) {
    handleCollectionDbError(colErr, "list-admin-collections");
  }

  return ((collectionRows ?? []) as unknown as CollectionWithDetailsRow[]).map(
    mapCollectionWithDetailsRow
  );
}

export async function listSiblingCollectionOptions(
  universityId: string
): Promise<Array<{ id: string; name: string }>> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select("id, name")
    .eq("university_id", universityId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    handleCollectionDbError(error, "list-sibling-collections");
  }

  return (data ?? []) as Array<{ id: string; name: string }>;
}

/**
 * Loads the `/admin/products` collection selector grouped by university in a
 * single embedded PostgREST query (replaces N+1 per-university collection loads).
 */
export async function listAdminProductsIndexGrouped(): Promise<
  AdminProductsIndexGroup[]
> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("universities")
    .select(
      "id, slug, name_th, name_en, sort_order, created_at, collections!collections_university_id_fkey(id, name, default_price_thb, sort_order, created_at, products(count))"
    )
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    handleCollectionDbError(error, "list-admin-products-index");
  }

  type UniIndexRow = {
    id: string;
    slug: string;
    name_th: string;
    name_en: string;
    collections?: Array<{
      id: string;
      name: string;
      default_price_thb: number;
      sort_order: number;
      created_at: string;
      products?: EmbeddedCountRow[];
    }> | null;
  };

  return ((data ?? []) as unknown as UniIndexRow[]).map((uni) => {
    const cols = Array.isArray(uni.collections) ? [...uni.collections] : [];
    cols.sort(
      (a, b) =>
        a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
    );
    return {
      university: {
        id: uni.id,
        slug: uni.slug,
        nameTh: uni.name_th,
        nameEn: uni.name_en
      },
      collections: cols.map((col) => ({
        id: col.id,
        name: col.name,
        defaultPriceThb: col.default_price_thb,
        productCount: col.products?.[0]?.count ?? 0
      }))
    };
  });
}

export async function getAdminCollectionById(
  collectionId: string
): Promise<AdminCollectionRecord | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select(
      "*, collection_size_surcharges(size, surcharge_thb), products(id, cover_image_url, sort_order)"
    )
    .eq("id", collectionId)
    .maybeSingle();

  if (error) {
    handleCollectionDbError(error, "get-admin-collection-by-id");
  }
  if (!data) {
    return null;
  }

  return mapCollectionWithDetailsRow(data as unknown as CollectionWithDetailsRow);
}

export async function getAdminCollectionContext(
  collectionId: string
): Promise<AdminCollectionContext | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select(
      "*, universities!collections_university_id_fkey!inner(*), collection_size_surcharges(size, surcharge_thb), products(id, cover_image_url, sort_order)"
    )
    .eq("id", collectionId)
    .maybeSingle();

  if (error) {
    handleCollectionDbError(error, "get-admin-collection-context");
  }
  if (!data) {
    return null;
  }

  const row = data as unknown as CollectionWithContextRow;
  const uniRow = Array.isArray(row.universities)
    ? row.universities[0]
    : row.universities;
  if (!uniRow) {
    return null;
  }

  return {
    university: mapEmbeddedUniversity(uniRow),
    collection: mapCollectionWithDetailsRow(row)
  };
}

export type AdminCollectionProductsContext = AdminCollectionContext & {
  siblingCollections: Array<{ id: string; name: string }>;
};

/**
 * Loads a collection, its parent university, and all sibling collections of
 * that university in a single nested PostgREST query.
 */
export async function getAdminCollectionProductsContext(
  collectionId: string
): Promise<AdminCollectionProductsContext | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select(
      "*, collection_size_surcharges(size, surcharge_thb), products(count), universities!collections_university_id_fkey!inner(*, collections!collections_university_id_fkey(id, name, sort_order, created_at))"
    )
    .eq("id", collectionId)
    .maybeSingle();

  if (error) {
    handleCollectionDbError(error, "get-admin-collection-products-context");
  }
  if (!data) {
    return null;
  }

  type EmbeddedUniWithSiblings = EmbeddedUniversityRow & {
    collections?: Array<{
      id: string;
      name: string;
      sort_order: number;
      created_at: string;
    }> | null;
  };
  type RowWithSiblings = CollectionWithDetailsRow & {
    universities: EmbeddedUniWithSiblings | EmbeddedUniWithSiblings[] | null;
  };

  const row = data as unknown as RowWithSiblings;
  const uniRow = Array.isArray(row.universities)
    ? row.universities[0]
    : row.universities;
  if (!uniRow) {
    return null;
  }

  const rawSiblings = Array.isArray(uniRow.collections)
    ? [...uniRow.collections]
    : [];
  rawSiblings.sort(
    (a, b) =>
      a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
  );

  return {
    university: mapEmbeddedUniversity(uniRow),
    collection: mapCollectionWithDetailsRow(row),
    siblingCollections: rawSiblings.map((c) => ({ id: c.id, name: c.name }))
  };
}

/**
 * Lightweight single-query slug lookup for product & collection mutations that
 * only need parent scope validation and cache invalidation slugs.
 */
export async function getCollectionSlugContext(
  collectionId: string
): Promise<AdminCollectionSlugContext | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select(
      "id, slug, university_id, universities!collections_university_id_fkey!inner(id, slug)"
    )
    .eq("id", collectionId)
    .maybeSingle();

  if (error) {
    handleCollectionDbError(error, "get-collection-slug-context");
  }
  if (!data) {
    return null;
  }

  const row = data as unknown as {
    id: string;
    slug: string;
    university_id: string;
    universities: { id: string; slug: string } | Array<{ id: string; slug: string }> | null;
  };
  const uni = Array.isArray(row.universities)
    ? row.universities[0]
    : row.universities;
  if (!uni) {
    return null;
  }

  return {
    collectionId: row.id,
    collectionSlug: row.slug,
    universityId: row.university_id,
    universitySlug: uni.slug
  };
}

export async function getNextCollectionSortOrder(
  universityId: string
): Promise<number> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select("sort_order")
    .eq("university_id", universityId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    handleCollectionDbError(error, "get-next-collection-sort-order");
  }

  const maxOrder = (data as { sort_order?: number } | null)?.sort_order;
  return typeof maxOrder === "number" ? maxOrder + 1 : 0;
}

export async function createCollectionRow(
  input: CreateCollectionRowInput
): Promise<Collection> {
  const client = getSupabaseServiceClient();
  const insertPayload: Record<string, unknown> = {
    university_id: input.universityId,
    slug: input.slug,
    name: input.name,
    description: input.description,
    cover_image_url: input.coverImageUrl ?? null,
    size_chart_image_url: input.sizeChartImageUrl ?? null,
    cover_image_aspect_ratio: input.coverImageAspectRatio,
    cover_image_fit: input.coverImageFit,
    product_image_aspect_ratio: input.productImageAspectRatio,
    product_image_fit: input.productImageFit,
    default_price_thb: input.defaultPriceThb,
    active: input.active,
    show_when_closed: input.showWhenClosed,
    sort_order: input.sortOrder
  };
  if (input.sizeGuide !== undefined && input.sizeGuide !== null) {
    insertPayload.size_guide = input.sizeGuide;
  }

  const { data, error } = await client
    .from("collections")
    .insert(insertPayload)
    .select("*")
    .single();

  if (error || !data) {
    handleCollectionDbError(
      error ?? new Error("Insert returned no row"),
      "create-collection"
    );
  }

  return mapCollectionRow(data as CollectionRow);
}

export async function updateCollectionRow(
  collectionId: string,
  patch: UpdateCollectionRowInput
): Promise<Collection> {
  const payload: Record<string, unknown> = {};
  if (patch.slug !== undefined) payload.slug = patch.slug;
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.description !== undefined) payload.description = patch.description;
  if (patch.coverImageUrl !== undefined) {
    payload.cover_image_url = patch.coverImageUrl;
  }
  if (patch.sizeChartImageUrl !== undefined) {
    payload.size_chart_image_url = patch.sizeChartImageUrl;
  }
  if (patch.sizeGuide !== undefined) {
    payload.size_guide = patch.sizeGuide;
  }
  if (patch.coverImageAspectRatio !== undefined) {
    payload.cover_image_aspect_ratio = patch.coverImageAspectRatio;
  }
  if (patch.coverImageFit !== undefined) {
    payload.cover_image_fit = patch.coverImageFit;
  }
  if (patch.productImageAspectRatio !== undefined) {
    payload.product_image_aspect_ratio = patch.productImageAspectRatio;
  }
  if (patch.productImageFit !== undefined) {
    payload.product_image_fit = patch.productImageFit;
  }
  if (patch.defaultPriceThb !== undefined) {
    payload.default_price_thb = patch.defaultPriceThb;
  }
  if (patch.active !== undefined) payload.active = patch.active;
  if (patch.showWhenClosed !== undefined) {
    payload.show_when_closed = patch.showWhenClosed;
  }
  if (patch.sortOrder !== undefined) payload.sort_order = patch.sortOrder;

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .update(payload)
    .eq("id", collectionId)
    .select("*")
    .maybeSingle();

  if (error) {
    handleCollectionDbError(error, "update-collection");
  }
  if (!data) {
    throw new NotFoundError("Collection not found.");
  }

  return mapCollectionRow(data as CollectionRow);
}

export async function upsertCollectionSizeSurcharges(
  collectionId: string,
  surcharges: SizeSurchargeMap
): Promise<void> {
  const client = getSupabaseServiceClient();
  const rows = JERSEY_SIZES.map((size) => ({
    collection_id: collectionId,
    size,
    surcharge_thb: surcharges[size] ?? 0
  }));

  const { error } = await client
    .from("collection_size_surcharges")
    .upsert(rows, { onConflict: "collection_id,size" });

  if (error) {
    handleCollectionDbError(error, "upsert-collection-size-surcharges");
  }
}

export async function updateCollectionSortOrders(
  universityId: string,
  orderedIds: readonly string[],
  currentSortOrderById?: ReadonlyMap<string, number>
): Promise<void> {
  const client = getSupabaseServiceClient();
  const updates: Array<Promise<void>> = [];

  for (let index = 0; index < orderedIds.length; index += 1) {
    const id = orderedIds[index];
    if (!id) continue;
    if (currentSortOrderById && currentSortOrderById.get(id) === index) {
      continue;
    }
    updates.push(
      (async () => {
        const { error } = await client
          .from("collections")
          .update({ sort_order: index })
          .eq("id", id)
          .eq("university_id", universityId);

        if (error) {
          handleCollectionDbError(error, "reorder-collections");
        }
      })()
    );
  }

  if (updates.length > 0) {
    await Promise.all(updates);
  }
}

export async function listCollectionSlugsForUniversity(
  universityId: string
): Promise<Set<string>> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select("slug")
    .eq("university_id", universityId);

  if (error) {
    handleCollectionDbError(error, "list-collection-slugs");
  }

  return new Set(
    ((data ?? []) as Array<{ slug: string }>).map((row) => row.slug)
  );
}
