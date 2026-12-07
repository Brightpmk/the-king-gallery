import "server-only";

import {
  resolveSizeSurchargeMap,
  type PickupPoint,
  type SizeSurchargeMap,
  type StoreSettings
} from "@/lib/domain/catalog";
import {
  DatabaseError,
  NotFoundError,
  ValidationError,
  extractSafeDatabaseDiagnostics
} from "@/lib/server/errors";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";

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

export type UpdateStoreSettingsRowPatch = {
  defaultBasePriceThb?: number | null;
  defaultSizeSurchargesThb?: SizeSurchargeMap;
  shippingFirstItemThb?: number;
  shippingAdditionalItemThb?: number;
  paymentQrImageUrl?: string | null;
  paymentPayeeName?: string | null;
  paymentAccountLabel?: string | null;
  paymentInstructions?: string | null;
  maxOrderQuantity?: number | null;
  quantityDiscountEnabled?: boolean;
  quantityDiscountMinQty?: number;
  quantityDiscountAmountThb?: number;
};

export type CreatePickupPointRowInput = {
  universityId: string;
  label: string;
  locationInstructions: string;
  active: boolean;
  sortOrder: number;
};

export type UpdatePickupPointRowPatch = {
  label?: string;
  locationInstructions?: string;
  active?: boolean;
  sortOrder?: number;
};

function mapStoreSettingsRow(row: StoreSettingsRow): StoreSettings {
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

function mapPickupPointRow(row: PickupPointRow): PickupPoint {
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

function handleSettingsDbError(error: unknown, operation: string): never {
  const diagnostics = extractSafeDatabaseDiagnostics(error, operation);
  console.error("Settings admin repository error", diagnostics);

  if (diagnostics.code === "23503") {
    throw new NotFoundError("Referenced university not found.");
  }
  if (diagnostics.code === "23514" || diagnostics.code === "22P02") {
    throw new ValidationError("Settings values failed database validation.");
  }

  throw new DatabaseError(
    "Unable to complete settings operation right now.",
    error
  );
}

export async function updateStoreSettingsRow(
  patch: UpdateStoreSettingsRowPatch
): Promise<StoreSettings> {
  const payload: Record<string, unknown> = {};

  if (patch.defaultBasePriceThb !== undefined) {
    payload.default_base_price_thb = patch.defaultBasePriceThb;
  }
  if (patch.defaultSizeSurchargesThb !== undefined) {
    payload.default_size_surcharges_thb = patch.defaultSizeSurchargesThb;
  }
  if (patch.shippingFirstItemThb !== undefined) {
    payload.shipping_first_item_thb = patch.shippingFirstItemThb;
  }
  if (patch.shippingAdditionalItemThb !== undefined) {
    payload.shipping_additional_item_thb = patch.shippingAdditionalItemThb;
  }
  if (patch.paymentQrImageUrl !== undefined) {
    payload.payment_qr_image_url = patch.paymentQrImageUrl;
  }
  if (patch.paymentPayeeName !== undefined) {
    payload.payment_payee_name = patch.paymentPayeeName;
  }
  if (patch.paymentAccountLabel !== undefined) {
    payload.payment_account_label = patch.paymentAccountLabel;
  }
  if (patch.paymentInstructions !== undefined) {
    payload.payment_instructions = patch.paymentInstructions;
  }
  if (patch.maxOrderQuantity !== undefined) {
    payload.max_order_quantity = patch.maxOrderQuantity;
  }
  if (patch.quantityDiscountEnabled !== undefined) {
    payload.quantity_discount_enabled = patch.quantityDiscountEnabled;
  }
  if (patch.quantityDiscountMinQty !== undefined) {
    payload.quantity_discount_min_qty = patch.quantityDiscountMinQty;
  }
  if (patch.quantityDiscountAmountThb !== undefined) {
    payload.quantity_discount_amount_thb = patch.quantityDiscountAmountThb;
  }

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("store_settings")
    .update(payload)
    .eq("singleton_key", true)
    .select("*")
    .single();

  if (error || !data) {
    handleSettingsDbError(
      error ?? new Error("Store settings singleton missing"),
      "update-store-settings"
    );
  }

  return mapStoreSettingsRow(data as StoreSettingsRow);
}

// ── Pickup Points ───────────────────────────────────────────────────────────

export async function listAllAdminPickupPoints(): Promise<PickupPoint[]> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("pickup_points")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    handleSettingsDbError(error, "list-all-pickup-points");
  }

  return ((data ?? []) as PickupPointRow[]).map(mapPickupPointRow);
}

export async function getNextPickupPointSortOrder(
  universityId: string
): Promise<number> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("pickup_points")
    .select("sort_order")
    .eq("university_id", universityId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    handleSettingsDbError(error, "get-next-pickup-sort-order");
  }

  const maxOrder = (data as { sort_order?: number } | null)?.sort_order;
  return typeof maxOrder === "number" ? maxOrder + 1 : 0;
}

export async function createPickupPointRow(
  input: CreatePickupPointRowInput
): Promise<PickupPoint> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("pickup_points")
    .insert({
      university_id: input.universityId,
      label: input.label,
      location_instructions: input.locationInstructions,
      active: input.active,
      sort_order: input.sortOrder
    })
    .select("*")
    .single();

  if (error || !data) {
    handleSettingsDbError(
      error ?? new Error("Insert returned no row"),
      "create-pickup-point"
    );
  }

  return mapPickupPointRow(data as PickupPointRow);
}

export async function updatePickupPointRow(
  id: string,
  patch: UpdatePickupPointRowPatch
): Promise<PickupPoint> {
  const payload: Record<string, unknown> = {};
  if (patch.label !== undefined) payload.label = patch.label;
  if (patch.locationInstructions !== undefined) {
    payload.location_instructions = patch.locationInstructions;
  }
  if (patch.active !== undefined) payload.active = patch.active;
  if (patch.sortOrder !== undefined) payload.sort_order = patch.sortOrder;

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("pickup_points")
    .update(payload)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    handleSettingsDbError(error, "update-pickup-point");
  }
  if (!data) {
    throw new NotFoundError("Pickup point not found.");
  }

  return mapPickupPointRow(data as PickupPointRow);
}

export async function updatePickupPointSortOrders(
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
          .from("pickup_points")
          .update({ sort_order: index })
          .eq("id", id)
          .eq("university_id", universityId);

        if (error) {
          handleSettingsDbError(error, "reorder-pickup-points");
        }
      })()
    );
  }

  if (updates.length > 0) {
    await Promise.all(updates);
  }
}

export async function deletePickupPointRow(
  id: string
): Promise<PickupPoint | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("pickup_points")
    .delete()
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    handleSettingsDbError(error, "delete-pickup-point");
  }

  return data ? mapPickupPointRow(data as PickupPointRow) : null;
}
