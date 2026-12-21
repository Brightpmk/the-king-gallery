import "server-only";

import {
  isImageAspectRatio,
  isImageFitMode,
  isValidSlug,
  type ImageAspectRatio,
  type ImageFitMode,
  type University
} from "@/lib/domain/catalog";
import { invalidateUniversityCatalogCache } from "@/lib/server/cache/catalog-cache";
import { NotFoundError, ValidationError } from "@/lib/server/errors";
import { optimizeCatalogImage } from "@/lib/server/media/image-validation";
import {
  deleteUniversityWithMediaCleanup,
  type MediaCleanupSummary
} from "@/lib/server/services/catalog-service";
import {
  deletePublicMediaBestEffort,
  uploadPublicMediaBuffer
} from "@/lib/server/storage/public-blob";
import {
  getUniversityById,
  listCollectionsByUniversity,
  type DeleteUniversityCascadeResult
} from "@/lib/server/supabase/catalog-repository";
import {
  createUniversityRow,
  filterUnreferencedMediaUrls,
  getNextUniversitySortOrder,
  listAdminUniversitiesWithCounts,
  updateUniversityRow,
  updateUniversitySortOrders,
  type AdminUniversityRecord,
  type UpdateUniversityRowInput
} from "@/lib/server/supabase/university-admin-repository";

const MAX_UNIVERSITY_NAME_LENGTH = 120;
const MAX_CAMPAIGN_HEADLINE_LENGTH = 120;
const MAX_CAMPAIGN_SUBTITLE_LENGTH = 180;
const MAX_CAMPAIGN_DESCRIPTION_LENGTH = 500;
const MAX_CAMPAIGN_CTA_LABEL_LENGTH = 60;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type HomepageCampaignMediaSlot = "desktop" | "mobile";

export type UpdateHomepageCampaignInput = {
  enabled?: boolean;
  featuredCollectionId?: string | null;
  imageAspectRatio?: unknown;
  imageFit?: unknown;
  headline?: string | null;
  subtitle?: string | null;
  description?: string | null;
  ctaLabel?: string | null;
};

export type CreateUniversityInput = {
  nameTh: string;
  nameEn: string;
  slug: string;
  active?: boolean;
};

export type UpdateUniversityInput = {
  nameTh?: string;
  nameEn?: string;
  slug?: string;
  active?: boolean;
  homepageCampaign?: UpdateHomepageCampaignInput;
};

function assertUuid(id: string): void {
  if (!UUID_PATTERN.test(id)) {
    throw new ValidationError("Invalid university identifier.");
  }
}

export function normalizeUniversitySlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

function validateUniversityFields(
  input: { nameTh?: string; nameEn?: string; slug?: string },
  requireAll: boolean
): { nameTh?: string; nameEn?: string; slug?: string } {
  const fieldErrors: Record<string, string> = {};
  const validated: { nameTh?: string; nameEn?: string; slug?: string } = {};

  if (requireAll || input.nameTh !== undefined) {
    const trimmed = (input.nameTh ?? "").trim();
    if (!trimmed) {
      fieldErrors.nameTh = "Thai name is required.";
    } else if (trimmed.length > MAX_UNIVERSITY_NAME_LENGTH) {
      fieldErrors.nameTh = `Thai name must be ${MAX_UNIVERSITY_NAME_LENGTH} characters or fewer.`;
    } else {
      validated.nameTh = trimmed;
    }
  }

  if (requireAll || input.nameEn !== undefined) {
    const trimmed = (input.nameEn ?? "").trim();
    if (!trimmed) {
      fieldErrors.nameEn = "English name is required.";
    } else if (trimmed.length > MAX_UNIVERSITY_NAME_LENGTH) {
      fieldErrors.nameEn = `English name must be ${MAX_UNIVERSITY_NAME_LENGTH} characters or fewer.`;
    } else {
      validated.nameEn = trimmed;
    }
  }

  if (requireAll || input.slug !== undefined) {
    const normalized = normalizeUniversitySlug(input.slug ?? "");
    if (!normalized || !isValidSlug(normalized)) {
      fieldErrors.slug =
        "Slug must be 1–64 lowercase letters, digits, or single hyphens (e.g. bangmod).";
    } else {
      validated.slug = normalized;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ValidationError(
      "Please check the highlighted university fields.",
      fieldErrors
    );
  }

  return validated;
}

export async function listAdminUniversities(): Promise<AdminUniversityRecord[]> {
  return listAdminUniversitiesWithCounts();
}

export async function createAdminUniversity(
  input: CreateUniversityInput
): Promise<University> {
  const validated = validateUniversityFields(input, true);
  const sortOrder = await getNextUniversitySortOrder();

  const created = await createUniversityRow({
    slug: validated.slug!,
    nameTh: validated.nameTh!,
    nameEn: validated.nameEn!,
    active: input.active ?? true,
    sortOrder
  });

  invalidateUniversityCatalogCache([created.slug]);
  return created;
}

async function validateHomepageCampaignFields(
  universityId: string,
  input: UpdateHomepageCampaignInput
): Promise<Partial<UpdateUniversityRowInput>> {
  const fieldErrors: Record<string, string> = {};
  const patch: Partial<UpdateUniversityRowInput> = {};

  if (typeof input.enabled === "boolean") {
    patch.homepageCampaignEnabled = input.enabled;
  }

  if (input.featuredCollectionId !== undefined) {
    if (
      input.featuredCollectionId === null ||
      input.featuredCollectionId.trim() === ""
    ) {
      patch.homepageFeaturedCollectionId = null;
    } else {
      const candidateId = input.featuredCollectionId.trim();
      if (!UUID_PATTERN.test(candidateId)) {
        fieldErrors["homepageCampaign.featuredCollectionId"] =
          "Invalid featured collection selection.";
      } else {
        const universityCollections =
          await listCollectionsByUniversity(universityId);
        const ownsCollection = universityCollections.some(
          (col) => col.id === candidateId
        );
        if (!ownsCollection) {
          fieldErrors["homepageCampaign.featuredCollectionId"] =
            "Featured collection must belong to this university.";
        } else {
          patch.homepageFeaturedCollectionId = candidateId;
        }
      }
    }
  }

  if (input.imageAspectRatio !== undefined) {
    if (!isImageAspectRatio(input.imageAspectRatio)) {
      fieldErrors["homepageCampaign.imageAspectRatio"] =
        "Invalid campaign image aspect ratio.";
    } else {
      patch.homepageCampaignImageAspectRatio =
        input.imageAspectRatio as ImageAspectRatio;
    }
  }

  if (input.imageFit !== undefined) {
    if (!isImageFitMode(input.imageFit)) {
      fieldErrors["homepageCampaign.imageFit"] =
        "Invalid campaign image fit mode.";
    } else {
      patch.homepageCampaignImageFit = input.imageFit as ImageFitMode;
    }
  }

  const optionalStrings: Array<{
    key: "headline" | "subtitle" | "description" | "ctaLabel";
    target: keyof UpdateUniversityRowInput;
    max: number;
    label: string;
  }> = [
    {
      key: "headline",
      target: "homepageCampaignHeadline",
      max: MAX_CAMPAIGN_HEADLINE_LENGTH,
      label: "Headline"
    },
    {
      key: "subtitle",
      target: "homepageCampaignSubtitle",
      max: MAX_CAMPAIGN_SUBTITLE_LENGTH,
      label: "Subtitle"
    },
    {
      key: "description",
      target: "homepageCampaignDescription",
      max: MAX_CAMPAIGN_DESCRIPTION_LENGTH,
      label: "Description"
    },
    {
      key: "ctaLabel",
      target: "homepageCampaignCtaLabel",
      max: MAX_CAMPAIGN_CTA_LABEL_LENGTH,
      label: "CTA label"
    }
  ];

  for (const field of optionalStrings) {
    const raw = input[field.key];
    if (raw === undefined) continue;
    const trimmed = (raw ?? "").trim();
    if (trimmed.length > field.max) {
      fieldErrors[`homepageCampaign.${field.key}`] =
        `${field.label} must be ${field.max} characters or fewer.`;
    } else {
      (patch as Record<string, unknown>)[field.target] =
        trimmed.length > 0 ? trimmed : null;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ValidationError(
      "Please check the highlighted Homepage Campaign fields.",
      fieldErrors
    );
  }

  return patch;
}

export async function updateAdminUniversity(
  id: string,
  input: UpdateUniversityInput
): Promise<University> {
  assertUuid(id);

  const existing = await getUniversityById(id);
  if (!existing) {
    throw new NotFoundError("University not found.");
  }

  const validated = validateUniversityFields(input, false);
  const campaignPatch = input.homepageCampaign
    ? await validateHomepageCampaignFields(id, input.homepageCampaign)
    : {};
  const hasActive = typeof input.active === "boolean";

  if (
    validated.nameTh === undefined &&
    validated.nameEn === undefined &&
    validated.slug === undefined &&
    !hasActive &&
    Object.keys(campaignPatch).length === 0
  ) {
    throw new ValidationError("No valid university fields were provided to update.");
  }

  const updated = await updateUniversityRow(id, {
    ...validated,
    ...campaignPatch,
    ...(hasActive ? { active: input.active } : {})
  });

  invalidateUniversityCatalogCache([existing.slug, updated.slug]);
  return updated;
}

export async function uploadUniversityCampaignMedia(params: {
  universityId: string;
  slot: HomepageCampaignMediaSlot;
  file: File | null;
}): Promise<{ university: University; replacedMediaCleaned: boolean }> {
  assertUuid(params.universityId);

  if (params.slot !== "desktop" && params.slot !== "mobile") {
    throw new ValidationError(
      "Campaign media slot must be 'desktop' or 'mobile'."
    );
  }

  const existing = await getUniversityById(params.universityId);
  if (!existing) {
    throw new NotFoundError("University not found.");
  }

  const processed = await optimizeCatalogImage(params.file, "cover");

  const uploaded = await uploadPublicMediaBuffer({
    namespace: "campaigns",
    scopeId: existing.id,
    buffer: processed.buffer,
    mimeType: processed.mimeType,
    extension: processed.extension
  });

  const previousUrl =
    params.slot === "desktop"
      ? existing.homepageCampaign.imageUrl
      : existing.homepageCampaign.mobileImageUrl;

  let updated: University;
  try {
    updated = await updateUniversityRow(
      existing.id,
      params.slot === "desktop"
        ? { homepageCampaignImageUrl: uploaded.url }
        : { homepageCampaignMobileImageUrl: uploaded.url }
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

  invalidateUniversityCatalogCache([existing.slug, updated.slug]);
  return { university: updated, replacedMediaCleaned };
}

export async function removeUniversityCampaignMedia(params: {
  universityId: string;
  slot: HomepageCampaignMediaSlot;
}): Promise<{ university: University; mediaCleaned: boolean }> {
  assertUuid(params.universityId);

  if (params.slot !== "desktop" && params.slot !== "mobile") {
    throw new ValidationError(
      "Campaign media slot must be 'desktop' or 'mobile'."
    );
  }

  const existing = await getUniversityById(params.universityId);
  if (!existing) {
    throw new NotFoundError("University not found.");
  }

  const previousUrl =
    params.slot === "desktop"
      ? existing.homepageCampaign.imageUrl
      : existing.homepageCampaign.mobileImageUrl;

  const updated = await updateUniversityRow(
    existing.id,
    params.slot === "desktop"
      ? { homepageCampaignImageUrl: null }
      : { homepageCampaignMobileImageUrl: null }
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

  invalidateUniversityCatalogCache([existing.slug, updated.slug]);
  return { university: updated, mediaCleaned };
}

export async function reorderAdminUniversities(
  orderedIds: readonly string[]
): Promise<AdminUniversityRecord[]> {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw new ValidationError("Provide the complete ordered list of university IDs.");
  }

  const existing = await listAdminUniversitiesWithCounts();
  const existingById = new Map(existing.map((u) => [u.id, u]));
  const uniqueRequested = new Set(orderedIds);

  if (
    uniqueRequested.size !== orderedIds.length ||
    uniqueRequested.size !== existingById.size ||
    orderedIds.some((id) => !existingById.has(id))
  ) {
    throw new ValidationError(
      "University reorder payload must match the exact current set of universities."
    );
  }

  const currentSortOrderById = new Map(
    existing.map((u) => [u.id, u.sortOrder])
  );
  await updateUniversitySortOrders(orderedIds, currentSortOrderById);
  invalidateUniversityCatalogCache(existing.map((u) => u.slug));

  return orderedIds.map((id, index) => ({
    ...existingById.get(id)!,
    sortOrder: index
  }));
}

/**
 * Permanently deletes a university and cascades its catalog/pickup descendants
 * (never affecting historical orders), cleans up unreferenced public media,
 * and invalidates storefront caches.
 */
export async function deleteAdminUniversity(
  id: string
): Promise<DeleteUniversityCascadeResult & { mediaCleanup: MediaCleanupSummary }> {
  assertUuid(id);

  const existing = await getUniversityById(id);
  if (!existing) {
    throw new NotFoundError("University not found.");
  }

  const deleted = await deleteUniversityWithMediaCleanup(id);
  if (!deleted) {
    throw new NotFoundError("University not found.");
  }

  invalidateUniversityCatalogCache([existing.slug]);
  return deleted;
}
