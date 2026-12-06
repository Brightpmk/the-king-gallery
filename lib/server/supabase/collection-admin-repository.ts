import "server-only";

import {
  resolveSizeSurchargeMap,
  type Collection,
  type SizeSurchargeMap,
  type University
} from "@/lib/domain/catalog";
import { JERSEY_SIZES } from "@/lib/domain/sizes";
import {
  ConflictError,
  DatabaseError,
  NotFoundError,
  ValidationError,
  extractSafeDatabaseDiagnostics
} from "@/lib/server/errors";
import {
  getSizeSurchargesByCollectionIds,
  getUniversityById
} from "@/lib/server/supabase/catalog-repository";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";

type CollectionRow = {
  id: string;
  university_id: string;
  slug: string;
  name: string;
  description: string | null;
  cover_image_url: string | null;
  size_chart_image_url: string | null;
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

  throw new DatabaseError(
    "Unable to complete collection operation right now.",
    error
  );
}

export async function listAdminCollectionsByUniversity(
  universityId: string
): Promise<AdminCollectionRecord[]> {
  const client = getSupabaseServiceClient();
  const { data: collectionRows, error: colErr } = await client
    .from("collections")
    .select("*")
    .eq("university_id", universityId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (colErr) {
    handleCollectionDbError(colErr, "list-admin-collections");
  }

  const collections = ((collectionRows ?? []) as CollectionRow[]).map(
    mapCollectionRow
  );
  if (collections.length === 0) {
    return [];
  }

  const collectionIds = collections.map((c) => c.id);
  const [surchargesByCollection, productsRes] = await Promise.all([
    getSizeSurchargesByCollectionIds(collectionIds),
    client
      .from("products")
      .select("id, collection_id")
      .in("collection_id", collectionIds)
  ]);

  if (productsRes.error) {
    handleCollectionDbError(productsRes.error, "count-collection-products");
  }

  const productCountByCol = new Map<string, number>();
  for (const row of (productsRes.data ?? []) as Array<{
    id: string;
    collection_id: string;
  }>) {
    productCountByCol.set(
      row.collection_id,
      (productCountByCol.get(row.collection_id) ?? 0) + 1
    );
  }

  return collections.map((collection) => ({
    ...collection,
    sizeSurcharges:
      surchargesByCollection.get(collection.id) ?? resolveSizeSurchargeMap(null),
    productCount: productCountByCol.get(collection.id) ?? 0
  }));
}

export async function getAdminCollectionById(
  collectionId: string
): Promise<AdminCollectionRecord | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("collections")
    .select("*")
    .eq("id", collectionId)
    .maybeSingle();

  if (error) {
    handleCollectionDbError(error, "get-admin-collection-by-id");
  }
  if (!data) {
    return null;
  }

  const collection = mapCollectionRow(data as CollectionRow);
  const [surchargesMap, productCountRes] = await Promise.all([
    getSizeSurchargesByCollectionIds([collection.id]),
    client
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("collection_id", collection.id)
  ]);

  if (productCountRes.error) {
    handleCollectionDbError(
      productCountRes.error,
      "count-single-collection-products"
    );
  }

  return {
    ...collection,
    sizeSurcharges:
      surchargesMap.get(collection.id) ?? resolveSizeSurchargeMap(null),
    productCount: productCountRes.count ?? 0
  };
}

export async function getAdminCollectionContext(
  collectionId: string
): Promise<AdminCollectionContext | null> {
  const collection = await getAdminCollectionById(collectionId);
  if (!collection) {
    return null;
  }

  const university = await getUniversityById(collection.universityId);
  if (!university) {
    return null;
  }

  return { university, collection };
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
  const { data, error } = await client
    .from("collections")
    .insert({
      university_id: input.universityId,
      slug: input.slug,
      name: input.name,
      description: input.description,
      cover_image_url: input.coverImageUrl ?? null,
      size_chart_image_url: input.sizeChartImageUrl ?? null,
      default_price_thb: input.defaultPriceThb,
      active: input.active,
      show_when_closed: input.showWhenClosed,
      sort_order: input.sortOrder
    })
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
  orderedIds: readonly string[]
): Promise<void> {
  const client = getSupabaseServiceClient();

  for (let index = 0; index < orderedIds.length; index += 1) {
    const id = orderedIds[index];
    if (!id) continue;
    const { error } = await client
      .from("collections")
      .update({ sort_order: index })
      .eq("id", id)
      .eq("university_id", universityId);

    if (error) {
      handleCollectionDbError(error, "reorder-collections");
    }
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
