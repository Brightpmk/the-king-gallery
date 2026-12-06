import "server-only";

import { isValidSlug, type University } from "@/lib/domain/catalog";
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
  listUniversities,
  type DeleteUniversityCascadeResult
} from "@/lib/server/supabase/catalog-repository";
import {
  createUniversityRow,
  filterUnreferencedMediaUrls,
  getNextUniversitySortOrder,
  listAdminUniversitiesWithCounts,
  updateUniversityRow,
  updateUniversitySortOrders,
  type AdminUniversityRecord
} from "@/lib/server/supabase/university-admin-repository";

const MAX_UNIVERSITY_NAME_LENGTH = 120;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type UniversityArtworkSlot = "logo" | "cover";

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
  const hasActive = typeof input.active === "boolean";

  if (
    validated.nameTh === undefined &&
    validated.nameEn === undefined &&
    validated.slug === undefined &&
    !hasActive
  ) {
    throw new ValidationError("No valid university fields were provided to update.");
  }

  const updated = await updateUniversityRow(id, {
    ...validated,
    ...(hasActive ? { active: input.active } : {})
  });

  invalidateUniversityCatalogCache([existing.slug, updated.slug]);
  return updated;
}

export async function reorderAdminUniversities(
  orderedIds: readonly string[]
): Promise<AdminUniversityRecord[]> {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw new ValidationError("Provide the complete ordered list of university IDs.");
  }

  const existing = await listUniversities();
  const existingIds = new Set(existing.map((u) => u.id));
  const uniqueRequested = new Set(orderedIds);

  if (
    uniqueRequested.size !== orderedIds.length ||
    uniqueRequested.size !== existingIds.size ||
    orderedIds.some((id) => !existingIds.has(id))
  ) {
    throw new ValidationError(
      "University reorder payload must match the exact current set of universities."
    );
  }

  await updateUniversitySortOrders(orderedIds);
  invalidateUniversityCatalogCache(existing.map((u) => u.slug));

  return listAdminUniversitiesWithCounts();
}

/**
 * Validates, optimizes to WebP, uploads to the dedicated public Vercel Blob
 * store (`universities/{id}/{uuid}.webp`), updates the university row, and
 * cleans up either the newly uploaded Blob on DB failure or the replaced Blob
 * if it is no longer referenced anywhere else.
 */
export async function uploadUniversityArtwork(params: {
  universityId: string;
  slot: UniversityArtworkSlot;
  file: File | null;
}): Promise<{ university: University; replacedMediaCleaned: boolean }> {
  assertUuid(params.universityId);

  if (params.slot !== "logo" && params.slot !== "cover") {
    throw new ValidationError("Artwork slot must be 'logo' or 'cover'.");
  }

  const existing = await getUniversityById(params.universityId);
  if (!existing) {
    throw new NotFoundError("University not found.");
  }

  const optimized = await optimizeCatalogImage(params.file, params.slot);
  const uploaded = await uploadPublicMediaBuffer({
    namespace: "universities",
    scopeId: existing.id,
    buffer: optimized.buffer,
    mimeType: optimized.mimeType,
    extension: optimized.extension
  });

  const previousUrl =
    params.slot === "logo" ? existing.logoUrl : existing.coverImageUrl;

  let updated: University;
  try {
    updated = await updateUniversityRow(
      existing.id,
      params.slot === "logo"
        ? { logoUrl: uploaded.url }
        : { coverImageUrl: uploaded.url }
    );
  } catch (error) {
    // Compensating cleanup for newly uploaded orphan on DB error.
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

  invalidateUniversityCatalogCache([updated.slug]);
  return { university: updated, replacedMediaCleaned };
}

/**
 * Clears a university's logo or cover image (DB-first), then performs
 * reference-safe best-effort Blob cleanup for the removed asset.
 */
export async function removeUniversityArtwork(params: {
  universityId: string;
  slot: UniversityArtworkSlot;
}): Promise<{ university: University; mediaCleaned: boolean }> {
  assertUuid(params.universityId);

  if (params.slot !== "logo" && params.slot !== "cover") {
    throw new ValidationError("Artwork slot must be 'logo' or 'cover'.");
  }

  const existing = await getUniversityById(params.universityId);
  if (!existing) {
    throw new NotFoundError("University not found.");
  }

  const previousUrl =
    params.slot === "logo" ? existing.logoUrl : existing.coverImageUrl;

  const updated = await updateUniversityRow(
    existing.id,
    params.slot === "logo" ? { logoUrl: null } : { coverImageUrl: null }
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

  invalidateUniversityCatalogCache([updated.slug]);
  return { university: updated, mediaCleaned };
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
