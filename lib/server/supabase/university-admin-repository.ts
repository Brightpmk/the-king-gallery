import "server-only";

import {
  DEFAULT_HOMEPAGE_CAMPAIGN_DISPLAY,
  resolveImageAspectRatio,
  resolveImageFitMode,
  type ImageAspectRatio,
  type ImageFitMode,
  type University
} from "@/lib/domain/catalog";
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

export type AdminUniversityCollectionOption = {
  id: string;
  slug: string;
  name: string;
  active: boolean;
  showWhenClosed: boolean;
  coverImageUrl: string | null;
};

export type AdminUniversityRecord = University & {
  collectionCount: number;
  productCount: number;
  pickupPointCount: number;
  collections: AdminUniversityCollectionOption[];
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
  homepageCampaignEnabled?: boolean;
  homepageFeaturedCollectionId?: string | null;
  homepageCampaignImageUrl?: string | null;
  homepageCampaignMobileImageUrl?: string | null;
  homepageCampaignImageAspectRatio?: ImageAspectRatio;
  homepageCampaignImageFit?: ImageFitMode;
  homepageCampaignHeadline?: string | null;
  homepageCampaignSubtitle?: string | null;
  homepageCampaignDescription?: string | null;
  homepageCampaignCtaLabel?: string | null;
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

function handleUniversityDbError(error: unknown, operation: string): never {
  const diagnostics = extractSafeDatabaseDiagnostics(error, operation);
  console.error("University admin repository error", diagnostics);

  if (diagnostics.code === "23505") {
    throw new ConflictError("A university with this slug already exists.");
  }
  if (diagnostics.code === "23514" || diagnostics.code === "22P02") {
    throw new ValidationError("University values failed database validation.");
  }
  if (diagnostics.code === "42703" || diagnostics.code === "PGRST204") {
    throw new DatabaseError(
      "Database migration 20261221000100_size_guide_and_homepage_campaigns.sql must be applied before saving Homepage Campaign settings.",
      error
    );
  }

  throw new DatabaseError("Unable to complete university operation right now.", error);
}

type EmbeddedCount = { count: number };

type UniversityWithCountsRow = UniversityRow & {
  collections?: Array<{
    id: string;
    slug: string;
    name: string;
    active: boolean;
    show_when_closed: boolean;
    cover_image_url: string | null;
    sort_order: number;
    created_at: string;
    products?: EmbeddedCount[];
  }> | null;
  pickup_points?: EmbeddedCount[] | null;
};

/**
 * Lists all universities in explicit sort order alongside descendant counts
 * (collections, products, pickup points) in a single PostgREST query.
 */
export async function listAdminUniversitiesWithCounts(): Promise<
  AdminUniversityRecord[]
> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("universities")
    .select(
      "*, collections!collections_university_id_fkey(id, slug, name, active, show_when_closed, cover_image_url, sort_order, created_at, products(count)), pickup_points(count)"
    )
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    handleUniversityDbError(error, "list-admin-universities");
  }

  return ((data ?? []) as unknown as UniversityWithCountsRow[]).map((row) => {
    const cols = Array.isArray(row.collections) ? [...row.collections] : [];
    cols.sort(
      (a, b) =>
        a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
    );
    let productCount = 0;
    for (const col of cols) {
      productCount += col.products?.[0]?.count ?? 0;
    }
    const pickupPointCount = row.pickup_points?.[0]?.count ?? 0;

    return {
      ...mapUniversityRow(row),
      collectionCount: cols.length,
      productCount,
      pickupPointCount,
      collections: cols.map((col) => ({
        id: col.id,
        slug: col.slug,
        name: col.name,
        active: col.active,
        showWhenClosed: col.show_when_closed,
        coverImageUrl: col.cover_image_url
      }))
    };
  });
}

export async function getFirstUniversityId(): Promise<string | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("universities")
    .select("id")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    handleUniversityDbError(error, "get-first-university-id");
  }

  return (data as { id?: string } | null)?.id ?? null;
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
  if (patch.homepageCampaignEnabled !== undefined) {
    updatePayload.homepage_campaign_enabled = patch.homepageCampaignEnabled;
  }
  if (patch.homepageFeaturedCollectionId !== undefined) {
    updatePayload.homepage_featured_collection_id =
      patch.homepageFeaturedCollectionId;
  }
  if (patch.homepageCampaignImageUrl !== undefined) {
    updatePayload.homepage_campaign_image_url = patch.homepageCampaignImageUrl;
  }
  if (patch.homepageCampaignMobileImageUrl !== undefined) {
    updatePayload.homepage_campaign_mobile_image_url =
      patch.homepageCampaignMobileImageUrl;
  }
  if (patch.homepageCampaignImageAspectRatio !== undefined) {
    updatePayload.homepage_campaign_image_aspect_ratio =
      patch.homepageCampaignImageAspectRatio;
  }
  if (patch.homepageCampaignImageFit !== undefined) {
    updatePayload.homepage_campaign_image_fit = patch.homepageCampaignImageFit;
  }
  if (patch.homepageCampaignHeadline !== undefined) {
    updatePayload.homepage_campaign_headline = patch.homepageCampaignHeadline;
  }
  if (patch.homepageCampaignSubtitle !== undefined) {
    updatePayload.homepage_campaign_subtitle = patch.homepageCampaignSubtitle;
  }
  if (patch.homepageCampaignDescription !== undefined) {
    updatePayload.homepage_campaign_description =
      patch.homepageCampaignDescription;
  }
  if (patch.homepageCampaignCtaLabel !== undefined) {
    updatePayload.homepage_campaign_cta_label = patch.homepageCampaignCtaLabel;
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
          .from("universities")
          .update({ sort_order: index })
          .eq("id", id);

        if (error) {
          handleUniversityDbError(error, "reorder-universities");
        }
      })()
    );
  }

  if (updates.length > 0) {
    await Promise.all(updates);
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
