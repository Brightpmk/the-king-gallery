import "server-only";

import type { University } from "@/lib/domain/catalog";
import {
  ConflictError,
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
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type AdminUniversityRecord = University & {
  collectionCount: number;
  productCount: number;
  pickupPointCount: number;
};

export type CreateUniversityRowInput = {
  slug: string;
  nameTh: string;
  nameEn: string;
  active: boolean;
  sortOrder: number;
};

export type UpdateUniversityRowInput = {
  slug?: string;
  nameTh?: string;
  nameEn?: string;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  active?: boolean;
  sortOrder?: number;
};

function mapUniversityRow(row: UniversityRow): University {
  return {
    id: row.id,
    slug: row.slug,
    nameTh: row.name_th,
    nameEn: row.name_en,
    logoUrl: row.logo_url,
    coverImageUrl: row.cover_image_url,
    active: row.active,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function handleUniversityDbError(error: unknown, operation: string): never {
  const diagnostics = extractSafeDatabaseDiagnostics(error, operation);
  console.error("University admin repository error", diagnostics);

  if (diagnostics.code === "23505") {
    throw new ConflictError("A university with this slug already exists.");
  }
  if (diagnostics.code === "23514" || diagnostics.code === "22P02") {
    throw new ValidationError("University values failed database validation.");
  }

  throw new DatabaseError("Unable to complete university operation right now.", error);
}

/**
 * Lists all universities in explicit sort order alongside descendant counts
 * (collections, products, pickup points) for admin display and destructive
 * delete confirmation previews.
 */
export async function listAdminUniversitiesWithCounts(): Promise<
  AdminUniversityRecord[]
> {
  const client = getSupabaseServiceClient();

  const [universitiesRes, collectionsRes, productsRes, pickupsRes] =
    await Promise.all([
      client
        .from("universities")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      client.from("collections").select("id, university_id"),
      client.from("products").select("id, collection_id"),
      client.from("pickup_points").select("id, university_id")
    ]);

  if (universitiesRes.error) {
    handleUniversityDbError(universitiesRes.error, "list-admin-universities");
  }
  if (collectionsRes.error) {
    handleUniversityDbError(collectionsRes.error, "count-university-collections");
  }
  if (productsRes.error) {
    handleUniversityDbError(productsRes.error, "count-university-products");
  }
  if (pickupsRes.error) {
    handleUniversityDbError(pickupsRes.error, "count-university-pickups");
  }

  const collectionToUniversity = new Map<string, string>();
  const collectionCountByUni = new Map<string, number>();
  for (const row of (collectionsRes.data ?? []) as Array<{
    id: string;
    university_id: string;
  }>) {
    collectionToUniversity.set(row.id, row.university_id);
    collectionCountByUni.set(
      row.university_id,
      (collectionCountByUni.get(row.university_id) ?? 0) + 1
    );
  }

  const productCountByUni = new Map<string, number>();
  for (const row of (productsRes.data ?? []) as Array<{
    id: string;
    collection_id: string;
  }>) {
    const uniId = collectionToUniversity.get(row.collection_id);
    if (!uniId) continue;
    productCountByUni.set(uniId, (productCountByUni.get(uniId) ?? 0) + 1);
  }

  const pickupCountByUni = new Map<string, number>();
  for (const row of (pickupsRes.data ?? []) as Array<{
    id: string;
    university_id: string;
  }>) {
    pickupCountByUni.set(
      row.university_id,
      (pickupCountByUni.get(row.university_id) ?? 0) + 1
    );
  }

  return ((universitiesRes.data ?? []) as UniversityRow[]).map((row) => ({
    ...mapUniversityRow(row),
    collectionCount: collectionCountByUni.get(row.id) ?? 0,
    productCount: productCountByUni.get(row.id) ?? 0,
    pickupPointCount: pickupCountByUni.get(row.id) ?? 0
  }));
}

export async function getNextUniversitySortOrder(): Promise<number> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("universities")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    handleUniversityDbError(error, "get-next-university-sort-order");
  }

  const maxOrder = (data as { sort_order?: number } | null)?.sort_order;
  return typeof maxOrder === "number" ? maxOrder + 1 : 0;
}

export async function createUniversityRow(
  input: CreateUniversityRowInput
): Promise<University> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("universities")
    .insert({
      slug: input.slug,
      name_th: input.nameTh,
      name_en: input.nameEn,
      active: input.active,
      sort_order: input.sortOrder
    })
    .select("*")
    .single();

  if (error || !data) {
    handleUniversityDbError(error ?? new Error("Insert returned no row"), "create-university");
  }

  return mapUniversityRow(data as UniversityRow);
}

export async function updateUniversityRow(
  id: string,
  patch: UpdateUniversityRowInput
): Promise<University> {
  const updatePayload: Record<string, unknown> = {};
  if (patch.slug !== undefined) updatePayload.slug = patch.slug;
  if (patch.nameTh !== undefined) updatePayload.name_th = patch.nameTh;
  if (patch.nameEn !== undefined) updatePayload.name_en = patch.nameEn;
  if (patch.logoUrl !== undefined) updatePayload.logo_url = patch.logoUrl;
  if (patch.coverImageUrl !== undefined) {
    updatePayload.cover_image_url = patch.coverImageUrl;
  }
  if (patch.active !== undefined) updatePayload.active = patch.active;
  if (patch.sortOrder !== undefined) updatePayload.sort_order = patch.sortOrder;

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("universities")
    .update(updatePayload)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    handleUniversityDbError(error, "update-university");
  }
  if (!data) {
    throw new NotFoundError("University not found.");
  }

  return mapUniversityRow(data as UniversityRow);
}

export async function updateUniversitySortOrders(
  orderedIds: readonly string[]
): Promise<void> {
  const client = getSupabaseServiceClient();

  for (let index = 0; index < orderedIds.length; index += 1) {
    const id = orderedIds[index];
    if (!id) continue;
    const { error } = await client
      .from("universities")
      .update({ sort_order: index })
      .eq("id", id);

    if (error) {
      handleUniversityDbError(error, "reorder-universities");
    }
  }
}

/**
 * Filters candidate media URLs through `public.kg_filter_unreferenced_media`
 * so post-commit Blob cleanup never deletes an asset referenced elsewhere.
 */
export async function filterUnreferencedMediaUrls(
  candidates: readonly string[]
): Promise<string[]> {
  const nonEmpty = candidates
    .map((url) => url.trim())
    .filter((url) => url.length > 0);
  if (nonEmpty.length === 0) {
    return [];
  }

  const client = getSupabaseServiceClient();
  const { data, error } = await client.rpc("kg_filter_unreferenced_media", {
    p_candidates: nonEmpty
  });

  if (error) {
    console.warn(
      "Media reference check failed; skipping cleanup to protect shared assets",
      extractSafeDatabaseDiagnostics(error, "filter-unreferenced-media")
    );
    return [];
  }

  return Array.isArray(data)
    ? data.filter((value: unknown): value is string => typeof value === "string")
    : [];
}
