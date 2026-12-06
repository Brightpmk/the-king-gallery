import "server-only";

import {
  createZeroSizeSurchargeMap,
  type PickupPoint,
  type SizeSurchargeMap,
  type StoreSettings
} from "@/lib/domain/catalog";
import { JERSEY_SIZES, type JerseySize } from "@/lib/domain/sizes";
import { invalidateStoreSettingsCache } from "@/lib/server/cache/catalog-cache";
import { NotFoundError, ValidationError } from "@/lib/server/errors";
import { validateLosslessAssetUpload } from "@/lib/server/media/image-validation";
import {
  deletePublicMediaBestEffort,
  uploadPublicMediaBuffer
} from "@/lib/server/storage/public-blob";
import {
  getPickupPointById,
  getStoreSettings,
  getUniversityById,
  listPickupPointsByUniversity
} from "@/lib/server/supabase/catalog-repository";
import {
  createPickupPointRow,
  deletePickupPointRow,
  getNextPickupPointSortOrder,
  listAllAdminPickupPoints,
  updatePickupPointRow,
  updatePickupPointSortOrders,
  updateStoreSettingsRow
} from "@/lib/server/supabase/settings-admin-repository";
import { filterUnreferencedMediaUrls } from "@/lib/server/supabase/university-admin-repository";

const MAX_THB_AMOUNT = 100_000;
const MAX_QUANTITY_LIMIT = 10_000;
const MAX_PAYEE_LENGTH = 120;
const MAX_INSTRUCTIONS_LENGTH = 600;
const MAX_PICKUP_LABEL_LENGTH = 120;
const MAX_PICKUP_LOCATION_LENGTH = 500;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type UpdateStoreSettingsInput = {
  defaultBasePriceThb?: number | null;
  defaultSizeSurchargesThb?: Record<string, unknown>;
  shippingFirstItemThb?: number;
  shippingAdditionalItemThb?: number;
  paymentPayeeName?: string | null;
  paymentAccountLabel?: string | null;
  paymentInstructions?: string | null;
  maxOrderQuantity?: number | null;
  quantityDiscountEnabled?: boolean;
  quantityDiscountMinQty?: number;
  quantityDiscountAmountThb?: number;
};

export type CreatePickupPointInput = {
  universityId: string;
  label: string;
  locationInstructions: string;
  active?: boolean;
};

export type UpdatePickupPointInput = {
  label?: string;
  locationInstructions?: string;
  active?: boolean;
};

function assertUuid(id: string, label = "identifier"): void {
  if (!UUID_PATTERN.test(id)) {
    throw new ValidationError(`Invalid ${label}.`);
  }
}

export async function getAdminStoreSettings(): Promise<StoreSettings> {
  return getStoreSettings();
}

/**
 * Validates and updates the singleton `store_settings` row.
 * Changing default base price or default surcharges ONLY affects future
 * collection creation prefills and never silently reprices existing entities.
 */
export async function updateAdminStoreSettings(
  input: UpdateStoreSettingsInput
): Promise<StoreSettings> {
  const current = await getStoreSettings();
  const fieldErrors: Record<string, string> = {};

  let defaultBasePriceThb = current.defaultBasePriceThb;
  if (input.defaultBasePriceThb !== undefined) {
    if (input.defaultBasePriceThb === null) {
      defaultBasePriceThb = null;
    } else {
      const n = Number(input.defaultBasePriceThb);
      if (!Number.isSafeInteger(n) || n <= 0 || n > MAX_THB_AMOUNT) {
        fieldErrors.defaultBasePriceThb = `Default base price must be empty or an integer between 1 and ${MAX_THB_AMOUNT} THB.`;
      } else {
        defaultBasePriceThb = n;
      }
    }
  }

  let defaultSizeSurchargesThb: SizeSurchargeMap | undefined;
  if (input.defaultSizeSurchargesThb !== undefined) {
    const map = createZeroSizeSurchargeMap();
    for (const size of JERSEY_SIZES) {
      const raw = input.defaultSizeSurchargesThb[size];
      if (raw === undefined || raw === null || raw === "") {
        map[size] = 0;
        continue;
      }
      const n = typeof raw === "number" ? raw : Number(raw);
      if (!Number.isSafeInteger(n) || n < 0 || n > MAX_THB_AMOUNT) {
        fieldErrors[`surcharge.${size}`] =
          `Default surcharge for ${size} must be an integer between 0 and ${MAX_THB_AMOUNT} THB.`;
      } else {
        map[size as JerseySize] = n;
      }
    }
    defaultSizeSurchargesThb = map;
  }

  let shippingFirstItemThb = current.shippingRates.firstItemThb;
  if (input.shippingFirstItemThb !== undefined) {
    const n = Number(input.shippingFirstItemThb);
    if (!Number.isSafeInteger(n) || n < 0 || n > MAX_THB_AMOUNT) {
      fieldErrors.shippingFirstItemThb = `First-item shipping fee must be an integer between 0 and ${MAX_THB_AMOUNT} THB.`;
    } else {
      shippingFirstItemThb = n;
    }
  }

  let shippingAdditionalItemThb = current.shippingRates.additionalItemThb;
  if (input.shippingAdditionalItemThb !== undefined) {
    const n = Number(input.shippingAdditionalItemThb);
    if (!Number.isSafeInteger(n) || n < 0 || n > MAX_THB_AMOUNT) {
      fieldErrors.shippingAdditionalItemThb = `Additional-item shipping fee must be an integer between 0 and ${MAX_THB_AMOUNT} THB.`;
    } else {
      shippingAdditionalItemThb = n;
    }
  }

  let paymentPayeeName = current.paymentPayeeName;
  if (input.paymentPayeeName !== undefined) {
    const trimmed = (input.paymentPayeeName ?? "").trim();
    if (trimmed.length > MAX_PAYEE_LENGTH) {
      fieldErrors.paymentPayeeName = `Payee name must be ${MAX_PAYEE_LENGTH} characters or fewer.`;
    } else {
      paymentPayeeName = trimmed || null;
    }
  }

  let paymentAccountLabel = current.paymentAccountLabel;
  if (input.paymentAccountLabel !== undefined) {
    const trimmed = (input.paymentAccountLabel ?? "").trim();
    if (trimmed.length > MAX_PAYEE_LENGTH) {
      fieldErrors.paymentAccountLabel = `Account label must be ${MAX_PAYEE_LENGTH} characters or fewer.`;
    } else {
      paymentAccountLabel = trimmed || null;
    }
  }

  let paymentInstructions = current.paymentInstructions;
  if (input.paymentInstructions !== undefined) {
    const trimmed = (input.paymentInstructions ?? "").trim();
    if (trimmed.length > MAX_INSTRUCTIONS_LENGTH) {
      fieldErrors.paymentInstructions = `Payment instructions must be ${MAX_INSTRUCTIONS_LENGTH} characters or fewer.`;
    } else {
      paymentInstructions = trimmed || null;
    }
  }

  let maxOrderQuantity = current.maxOrderQuantity;
  if (input.maxOrderQuantity !== undefined) {
    if (input.maxOrderQuantity === null) {
      maxOrderQuantity = null;
    } else {
      const n = Number(input.maxOrderQuantity);
      if (!Number.isSafeInteger(n) || n < 1 || n > MAX_QUANTITY_LIMIT) {
        fieldErrors.maxOrderQuantity = `Max order quantity must be unlimited (empty) or an integer between 1 and ${MAX_QUANTITY_LIMIT}.`;
      } else {
        maxOrderQuantity = n;
      }
    }
  }

  const quantityDiscountEnabled =
    typeof input.quantityDiscountEnabled === "boolean"
      ? input.quantityDiscountEnabled
      : current.quantityDiscount.enabled;

  let quantityDiscountMinQty = current.quantityDiscount.minQuantity;
  if (input.quantityDiscountMinQty !== undefined) {
    const n = Number(input.quantityDiscountMinQty);
    if (!Number.isSafeInteger(n) || n < 1 || n > MAX_QUANTITY_LIMIT) {
      fieldErrors.quantityDiscountMinQty = `Minimum quantity must be an integer between 1 and ${MAX_QUANTITY_LIMIT}.`;
    } else {
      quantityDiscountMinQty = n;
    }
  }

  let quantityDiscountAmountThb = current.quantityDiscount.fixedDiscountThb;
  if (input.quantityDiscountAmountThb !== undefined) {
    const n = Number(input.quantityDiscountAmountThb);
    if (!Number.isSafeInteger(n) || n < 0 || n > MAX_THB_AMOUNT) {
      fieldErrors.quantityDiscountAmountThb = `Discount amount must be an integer between 0 and ${MAX_THB_AMOUNT} THB.`;
    } else {
      quantityDiscountAmountThb = n;
    }
  }

  if (quantityDiscountEnabled && quantityDiscountAmountThb <= 0) {
    fieldErrors.quantityDiscountAmountThb =
      "Enter a positive discount amount (THB) before enabling quantity discount.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ValidationError(
      "Please check the highlighted settings fields.",
      fieldErrors
    );
  }

  const updated = await updateStoreSettingsRow({
    defaultBasePriceThb,
    ...(defaultSizeSurchargesThb !== undefined
      ? { defaultSizeSurchargesThb }
      : {}),
    shippingFirstItemThb,
    shippingAdditionalItemThb,
    paymentPayeeName,
    paymentAccountLabel,
    paymentInstructions,
    maxOrderQuantity,
    quantityDiscountEnabled,
    quantityDiscountMinQty,
    quantityDiscountAmountThb
  });

  invalidateStoreSettingsCache();
  return updated;
}

/**
 * Validates and uploads merchant Payment QR losslessly (preserving QR
 * scannability without lossy recompression) to `payment-qr/{uuid}.{ext}` in
 * the public Vercel Blob store, with compensating cleanup on DB error and
 * reference-safe cleanup of the replaced QR image.
 */
export async function uploadPaymentQrImage(file: File | null): Promise<{
  settings: StoreSettings;
  replacedMediaCleaned: boolean;
}> {
  const current = await getStoreSettings();
  const validated = await validateLosslessAssetUpload(file, "qr");

  const uploaded = await uploadPublicMediaBuffer({
    namespace: "payment-qr",
    buffer: validated.buffer,
    mimeType: validated.mimeType,
    extension: validated.extension
  });

  let updated: StoreSettings;
  try {
    updated = await updateStoreSettingsRow({
      paymentQrImageUrl: uploaded.url
    });
  } catch (error) {
    await deletePublicMediaBestEffort(uploaded.url);
    throw error;
  }

  let replacedMediaCleaned = false;
  if (current.paymentQrImageUrl && current.paymentQrImageUrl !== uploaded.url) {
    const safeToDelete = await filterUnreferencedMediaUrls([
      current.paymentQrImageUrl
    ]);
    for (const url of safeToDelete) {
      const cleanup = await deletePublicMediaBestEffort(url);
      if (cleanup.status === "deleted") {
        replacedMediaCleaned = true;
      }
    }
  }

  invalidateStoreSettingsCache();
  return { settings: updated, replacedMediaCleaned };
}

export async function removePaymentQrImage(): Promise<{
  settings: StoreSettings;
  mediaCleaned: boolean;
}> {
  const current = await getStoreSettings();
  const updated = await updateStoreSettingsRow({
    paymentQrImageUrl: null
  });

  let mediaCleaned = false;
  if (current.paymentQrImageUrl) {
    const safeToDelete = await filterUnreferencedMediaUrls([
      current.paymentQrImageUrl
    ]);
    for (const url of safeToDelete) {
      const cleanup = await deletePublicMediaBestEffort(url);
      if (cleanup.status === "deleted") {
        mediaCleaned = true;
      }
    }
  }

  invalidateStoreSettingsCache();
  return { settings: updated, mediaCleaned };
}

// ── Pickup Points Management ────────────────────────────────────────────────

function validatePickupPointFields(
  input: { label?: string; locationInstructions?: string },
  requireAll: boolean
): { label?: string; locationInstructions?: string } {
  const fieldErrors: Record<string, string> = {};
  const validated: { label?: string; locationInstructions?: string } = {};

  if (requireAll || input.label !== undefined) {
    const trimmed = (input.label ?? "").trim();
    if (!trimmed) {
      fieldErrors.label = "Pickup point label is required.";
    } else if (trimmed.length > MAX_PICKUP_LABEL_LENGTH) {
      fieldErrors.label = `Label must be ${MAX_PICKUP_LABEL_LENGTH} characters or fewer.`;
    } else {
      validated.label = trimmed;
    }
  }

  if (requireAll || input.locationInstructions !== undefined) {
    const trimmed = (input.locationInstructions ?? "").trim();
    if (!trimmed) {
      fieldErrors.locationInstructions = "Location & instructions are required.";
    } else if (trimmed.length > MAX_PICKUP_LOCATION_LENGTH) {
      fieldErrors.locationInstructions = `Location instructions must be ${MAX_PICKUP_LOCATION_LENGTH} characters or fewer.`;
    } else {
      validated.locationInstructions = trimmed;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ValidationError(
      "Please check the highlighted pickup point fields.",
      fieldErrors
    );
  }

  return validated;
}

export async function listAdminPickupPoints(
  universityId?: string
): Promise<PickupPoint[]> {
  if (!universityId) {
    return listAllAdminPickupPoints();
  }
  assertUuid(universityId, "university identifier");
  const university = await getUniversityById(universityId);
  if (!university) {
    throw new NotFoundError("University not found.");
  }
  return listPickupPointsByUniversity(universityId);
}

export async function createAdminPickupPoint(
  input: CreatePickupPointInput
): Promise<PickupPoint> {
  assertUuid(input.universityId, "university identifier");
  const university = await getUniversityById(input.universityId);
  if (!university) {
    throw new NotFoundError("University not found.");
  }

  const validated = validatePickupPointFields(input, true);
  const sortOrder = await getNextPickupPointSortOrder(university.id);

  const created = await createPickupPointRow({
    universityId: university.id,
    label: validated.label!,
    locationInstructions: validated.locationInstructions!,
    active: input.active ?? true,
    sortOrder
  });

  invalidateStoreSettingsCache([university.slug]);
  return created;
}

export async function updateAdminPickupPoint(
  id: string,
  input: UpdatePickupPointInput
): Promise<PickupPoint> {
  assertUuid(id, "pickup point identifier");
  const existing = await getPickupPointById(id);
  if (!existing) {
    throw new NotFoundError("Pickup point not found.");
  }

  const validated = validatePickupPointFields(input, false);
  const hasActive = typeof input.active === "boolean";

  if (
    validated.label === undefined &&
    validated.locationInstructions === undefined &&
    !hasActive
  ) {
    throw new ValidationError("No valid pickup point fields were provided.");
  }

  const updated = await updatePickupPointRow(id, {
    ...validated,
    ...(hasActive ? { active: input.active } : {})
  });

  const university = await getUniversityById(existing.universityId);
  invalidateStoreSettingsCache([university?.slug]);
  return updated;
}

export async function reorderAdminPickupPoints(
  universityId: string,
  orderedIds: readonly string[]
): Promise<PickupPoint[]> {
  assertUuid(universityId, "university identifier");
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw new ValidationError(
      "Provide the complete ordered list of pickup point IDs."
    );
  }

  const university = await getUniversityById(universityId);
  if (!university) {
    throw new NotFoundError("University not found.");
  }

  const existing = await listPickupPointsByUniversity(universityId);
  const existingIds = new Set(existing.map((p) => p.id));
  const uniqueRequested = new Set(orderedIds);

  if (
    uniqueRequested.size !== orderedIds.length ||
    uniqueRequested.size !== existingIds.size ||
    orderedIds.some((id) => !existingIds.has(id))
  ) {
    throw new ValidationError(
      "Pickup point reorder payload must match the exact current set of pickup points for this university."
    );
  }

  await updatePickupPointSortOrders(universityId, orderedIds);
  invalidateStoreSettingsCache([university.slug]);
  return listPickupPointsByUniversity(universityId);
}

export async function deleteAdminPickupPoint(id: string): Promise<PickupPoint> {
  assertUuid(id, "pickup point identifier");
  const existing = await getPickupPointById(id);
  if (!existing) {
    throw new NotFoundError("Pickup point not found.");
  }

  const deleted = await deletePickupPointRow(id);
  if (!deleted) {
    throw new NotFoundError("Pickup point not found.");
  }

  const university = await getUniversityById(existing.universityId);
  invalidateStoreSettingsCache([university?.slug]);
  return deleted;
}
