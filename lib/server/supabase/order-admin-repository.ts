import "server-only";

import type {
  AdminOrderDetail,
  AdminOrderItemRecord,
  AdminOrderListFilters,
  AdminOrderListItem,
  AdminOrderUniversityOption
} from "@/lib/admin/orders";
import type { FulfillmentStatus, PaymentStatus } from "@/lib/domain/orders";
import type { DeliveryMethod } from "@/lib/domain/pricing";
import { isJerseySize } from "@/lib/domain/sizes";
import {
  DatabaseError,
  ValidationError,
  extractSafeDatabaseDiagnostics
} from "@/lib/server/errors";
import { isBlobSlipReference } from "@/lib/server/storage/private-slip-blob";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";

type OrderListRow = {
  id: string;
  order_id: string;
  created_at: string;
  updated_at: string;
  full_name: string;
  phone: string;
  instagram: string | null;
  university_id_snapshot: string;
  university_name_en_snapshot: string;
  university_name_th_snapshot: string;
  delivery_method: DeliveryMethod;
  pickup_point_label_snapshot: string | null;
  item_count: number;
  merchandise_subtotal_thb: number;
  discount_thb: number;
  net_merchandise_thb: number;
  shipping_fee_thb: number;
  total_thb: number;
  payment_status: PaymentStatus;
  fulfillment_status: FulfillmentStatus;
  transfer_at: string;
  shipping_provider: string | null;
  tracking_number: string | null;
};

type OrderDetailRow = OrderListRow & {
  shipping_address: string | null;
  pickup_point_id_snapshot: string | null;
  pickup_point_location_snapshot: string | null;
  shipping_first_rate_snapshot_thb: number;
  shipping_additional_rate_snapshot_thb: number;
  quantity_discount_applied: boolean;
  quantity_discount_min_qty_snapshot: number | null;
  quantity_discount_amount_snapshot_thb: number | null;
  staff_notes: string | null;
  slip_file_id: string | null;
};

type OrderItemRow = {
  id: string;
  item_id: string;
  sequence_number: number;
  collection_id_snapshot: string;
  collection_slug_snapshot: string;
  collection_name_snapshot: string;
  product_uuid_snapshot: string;
  product_id_snapshot: string;
  product_name_snapshot: string;
  color_snapshot: string;
  size: string;
  printed_name: string;
  printed_number: string;
  quantity: 1;
  base_price_thb: number;
  size_surcharge_thb: number;
  unit_price_thb: number;
  line_total_thb: number;
};

const ORDER_LIST_SELECT = [
  "id",
  "order_id",
  "created_at",
  "updated_at",
  "full_name",
  "phone",
  "instagram",
  "university_id_snapshot",
  "university_name_en_snapshot",
  "university_name_th_snapshot",
  "delivery_method",
  "pickup_point_label_snapshot",
  "item_count",
  "merchandise_subtotal_thb",
  "discount_thb",
  "net_merchandise_thb",
  "shipping_fee_thb",
  "total_thb",
  "payment_status",
  "fulfillment_status",
  "transfer_at",
  "shipping_provider",
  "tracking_number"
].join(", ");

const ORDER_DETAIL_SELECT = [
  ORDER_LIST_SELECT,
  "shipping_address",
  "pickup_point_id_snapshot",
  "pickup_point_location_snapshot",
  "shipping_first_rate_snapshot_thb",
  "shipping_additional_rate_snapshot_thb",
  "quantity_discount_applied",
  "quantity_discount_min_qty_snapshot",
  "quantity_discount_amount_snapshot_thb",
  "staff_notes",
  "slip_file_id"
].join(", ");

function mapOrderListItem(row: OrderListRow): AdminOrderListItem {
  return {
    id: row.id,
    orderId: row.order_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    fullName: row.full_name,
    phone: row.phone,
    instagram: row.instagram,
    universityId: row.university_id_snapshot,
    universityNameEn: row.university_name_en_snapshot,
    universityNameTh: row.university_name_th_snapshot,
    deliveryMethod: row.delivery_method,
    pickupPointLabel: row.pickup_point_label_snapshot,
    itemCount: row.item_count,
    merchandiseSubtotalThb: row.merchandise_subtotal_thb,
    discountThb: row.discount_thb,
    netMerchandiseThb: row.net_merchandise_thb,
    shippingFeeThb: row.shipping_fee_thb,
    totalThb: row.total_thb,
    paymentStatus: row.payment_status,
    fulfillmentStatus: row.fulfillment_status,
    transferAt: row.transfer_at,
    shippingProvider: row.shipping_provider,
    trackingNumber: row.tracking_number
  };
}

function escapePostgrestIlike(raw: string): string {
  return raw
    .replace(/[%_\\]/g, "\\$&")
    .replace(/[(),]/g, " ")
    .trim();
}

const BANGKOK_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function bangkokDateRangeToUtcBounds(
  dateFrom?: string,
  dateTo?: string
): { fromIso?: string; toExclusiveIso?: string } {
  let fromIso: string | undefined;
  let toExclusiveIso: string | undefined;

  if (dateFrom && BANGKOK_DATE_RE.test(dateFrom)) {
    fromIso = new Date(`${dateFrom}T00:00:00+07:00`).toISOString();
  }
  if (dateTo && BANGKOK_DATE_RE.test(dateTo)) {
    const startOfTo = new Date(`${dateTo}T00:00:00+07:00`);
    toExclusiveIso = new Date(
      startOfTo.getTime() + 24 * 60 * 60 * 1000
    ).toISOString();
  }

  return { fromIso, toExclusiveIso };
}

export async function listOrderSnapshotUniversities(): Promise<
  AdminOrderUniversityOption[]
> {
  const client = getSupabaseServiceClient();
  const [{ data: liveUnis }, { data: orderUnis }] = await Promise.all([
    client
      .from("universities")
      .select("id, name_en, name_th")
      .order("sort_order", { ascending: true }),
    client
      .from("orders")
      .select(
        "university_id_snapshot, university_name_en_snapshot, university_name_th_snapshot"
      )
      .limit(2000)
  ]);

  const byId = new Map<string, AdminOrderUniversityOption>();
  for (const row of (liveUnis ?? []) as Array<{
    id: string;
    name_en: string;
    name_th: string;
  }>) {
    byId.set(row.id, {
      id: row.id,
      nameEn: row.name_en,
      nameTh: row.name_th
    });
  }
  for (const row of (orderUnis ?? []) as Array<{
    university_id_snapshot: string;
    university_name_en_snapshot: string;
    university_name_th_snapshot: string;
  }>) {
    if (!byId.has(row.university_id_snapshot)) {
      byId.set(row.university_id_snapshot, {
        id: row.university_id_snapshot,
        nameEn: `${row.university_name_en_snapshot} (Historical)`,
        nameTh: row.university_name_th_snapshot
      });
    }
  }

  return Array.from(byId.values());
}

export async function listAdminOrdersPage(
  filters: AdminOrderListFilters = {}
): Promise<{
  orders: AdminOrderListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}> {
  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const pageSize = Math.min(50, Math.max(10, Math.floor(filters.pageSize ?? 20)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const client = getSupabaseServiceClient();
  let query = client
    .from("orders")
    .select(ORDER_LIST_SELECT, { count: "exact" });

  if (filters.paymentStatus && filters.paymentStatus !== "all") {
    query = query.eq("payment_status", filters.paymentStatus);
  }
  if (filters.fulfillmentStatus && filters.fulfillmentStatus !== "all") {
    query = query.eq("fulfillment_status", filters.fulfillmentStatus);
  }
  if (filters.deliveryMethod && filters.deliveryMethod !== "all") {
    query = query.eq("delivery_method", filters.deliveryMethod);
  }
  if (filters.universityId && filters.universityId !== "all") {
    query = query.eq("university_id_snapshot", filters.universityId);
  }

  const { fromIso, toExclusiveIso } = bangkokDateRangeToUtcBounds(
    filters.dateFrom,
    filters.dateTo
  );
  if (fromIso) {
    query = query.gte("created_at", fromIso);
  }
  if (toExclusiveIso) {
    query = query.lt("created_at", toExclusiveIso);
  }

  const rawSearch = filters.search?.trim() ?? "";
  if (rawSearch) {
    const safe = escapePostgrestIlike(rawSearch);
    if (safe) {
      const pattern = `%${safe}%`;
      query = query.or(
        [
          `order_id.ilike.${pattern}`,
          `full_name.ilike.${pattern}`,
          `phone.ilike.${pattern}`,
          `tracking_number.ilike.${pattern}`,
          `university_name_en_snapshot.ilike.${pattern}`,
          `university_name_th_snapshot.ilike.${pattern}`
        ].join(",")
      );
    }
  }

  switch (filters.sort) {
    case "created_asc":
      query = query
        .order("created_at", { ascending: true })
        .order("id", { ascending: true });
      break;
    case "total_desc":
      query = query
        .order("total_thb", { ascending: false })
        .order("created_at", { ascending: false });
      break;
    case "total_asc":
      query = query
        .order("total_thb", { ascending: true })
        .order("created_at", { ascending: false });
      break;
    default:
      query = query
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });
      break;
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
    console.error(
      "Admin orders list query failed",
      extractSafeDatabaseDiagnostics(error, "list-admin-orders")
    );
    throw new DatabaseError("Unable to load orders right now.", error);
  }

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return {
    orders: ((data ?? []) as unknown as OrderListRow[]).map(mapOrderListItem),
    page,
    pageSize,
    totalCount,
    totalPages
  };
}

const ORDER_ITEMS_EMBED_SELECT = [
  "id",
  "item_id",
  "sequence_number",
  "collection_id_snapshot",
  "collection_slug_snapshot",
  "collection_name_snapshot",
  "product_uuid_snapshot",
  "product_id_snapshot",
  "product_name_snapshot",
  "color_snapshot",
  "size",
  "printed_name",
  "printed_number",
  "quantity",
  "base_price_thb",
  "size_surcharge_thb",
  "unit_price_thb",
  "line_total_thb"
].join(", ");

const ORDER_DETAIL_WITH_ITEMS_SELECT = `${ORDER_DETAIL_SELECT}, order_items(${ORDER_ITEMS_EMBED_SELECT})`;

type OrderDetailWithItemsRow = OrderDetailRow & {
  order_items?: OrderItemRow[] | null;
};

function mapOrderDetailWithItemsRow(
  row: OrderDetailWithItemsRow
): AdminOrderDetail {
  const rawItems = Array.isArray(row.order_items)
    ? [...row.order_items].sort(
        (a, b) => a.sequence_number - b.sequence_number
      )
    : [];

  const items: AdminOrderItemRecord[] = [];
  for (const itemRow of rawItems) {
    if (!isJerseySize(itemRow.size)) continue;
    items.push({
      id: itemRow.id,
      itemId: itemRow.item_id,
      sequenceNumber: itemRow.sequence_number,
      collectionId: itemRow.collection_id_snapshot,
      collectionSlug: itemRow.collection_slug_snapshot,
      collectionName: itemRow.collection_name_snapshot,
      productUuid: itemRow.product_uuid_snapshot,
      productId: itemRow.product_id_snapshot,
      productName: itemRow.product_name_snapshot,
      color: itemRow.color_snapshot,
      size: itemRow.size,
      printedName: itemRow.printed_name,
      printedNumber: itemRow.printed_number,
      quantity: 1,
      basePriceThb: itemRow.base_price_thb,
      sizeSurchargeThb: itemRow.size_surcharge_thb,
      unitPriceThb: itemRow.unit_price_thb,
      lineTotalThb: itemRow.line_total_thb
    });
  }

  return {
    ...mapOrderListItem(row),
    shippingAddress: row.shipping_address,
    pickupPointId: row.pickup_point_id_snapshot,
    pickupPointLocation: row.pickup_point_location_snapshot,
    shippingFirstRateSnapshotThb: row.shipping_first_rate_snapshot_thb,
    shippingAdditionalRateSnapshotThb: row.shipping_additional_rate_snapshot_thb,
    quantityDiscountApplied: row.quantity_discount_applied,
    quantityDiscountMinQtySnapshot: row.quantity_discount_min_qty_snapshot,
    quantityDiscountAmountSnapshotThb: row.quantity_discount_amount_snapshot_thb,
    staffNotes: row.staff_notes,
    hasPaymentSlip:
      typeof row.slip_file_id === "string" &&
      isBlobSlipReference(row.slip_file_id),
    items
  };
}

export async function getAdminOrderDetailByOrderId(
  orderId: string
): Promise<AdminOrderDetail | null> {
  const client = getSupabaseServiceClient();
  const { data: orderData, error: orderError } = await client
    .from("orders")
    .select(ORDER_DETAIL_WITH_ITEMS_SELECT)
    .eq("order_id", orderId)
    .maybeSingle();

  if (orderError) {
    console.error(
      "Admin order detail query failed",
      extractSafeDatabaseDiagnostics(orderError, "get-admin-order-detail")
    );
    throw new DatabaseError("Unable to load order details right now.", orderError);
  }

  if (!orderData) {
    return null;
  }

  return mapOrderDetailWithItemsRow(
    orderData as unknown as OrderDetailWithItemsRow
  );
}

export async function getOrderOperationalMetaByOrderId(
  orderId: string
): Promise<OrderBulkCheckRow | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("orders")
    .select("order_id, payment_status, fulfillment_status, delivery_method")
    .eq("order_id", orderId)
    .maybeSingle();

  if (error) {
    console.error(
      "Admin order meta query failed",
      extractSafeDatabaseDiagnostics(error, "get-admin-order-meta")
    );
    throw new DatabaseError("Unable to load order right now.", error);
  }

  if (!data) {
    return null;
  }

  const row = data as {
    order_id: string;
    payment_status: PaymentStatus;
    fulfillment_status: FulfillmentStatus;
    delivery_method: DeliveryMethod;
  };
  return {
    orderId: row.order_id,
    paymentStatus: row.payment_status,
    fulfillmentStatus: row.fulfillment_status,
    deliveryMethod: row.delivery_method
  };
}

export type OrderBulkCheckRow = {
  orderId: string;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  deliveryMethod: DeliveryMethod;
};

export async function getOrdersStatusMetaByOrderIds(
  orderIds: readonly string[]
): Promise<Map<string, OrderBulkCheckRow>> {
  const uniqueIds = Array.from(new Set(orderIds));
  const map = new Map<string, OrderBulkCheckRow>();
  if (uniqueIds.length === 0) return map;

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("orders")
    .select("order_id, payment_status, fulfillment_status, delivery_method")
    .in("order_id", uniqueIds);

  if (error) {
    console.error(
      "Bulk order metadata lookup failed",
      extractSafeDatabaseDiagnostics(error, "get-orders-status-meta")
    );
    throw new DatabaseError("Unable to inspect target orders.", error);
  }

  for (const row of (data ?? []) as Array<{
    order_id: string;
    payment_status: PaymentStatus;
    fulfillment_status: FulfillmentStatus;
    delivery_method: DeliveryMethod;
  }>) {
    map.set(row.order_id, {
      orderId: row.order_id,
      paymentStatus: row.payment_status,
      fulfillmentStatus: row.fulfillment_status,
      deliveryMethod: row.delivery_method
    });
  }

  return map;
}

export type OrderOperationalPatch = {
  paymentStatus?: PaymentStatus;
  fulfillmentStatus?: FulfillmentStatus;
  shippingProvider?: string | null;
  trackingNumber?: string | null;
  staffNotes?: string | null;
};

/**
 * Updates ONLY mutable operational columns on `orders` and returns the full
 * refreshed order detail (including embedded items) in a single round-trip.
 * Customer contact, personalization, and financial snapshots are immutable.
 */
export async function updateOrderOperationalColumns(
  orderId: string,
  patch: OrderOperationalPatch
): Promise<AdminOrderDetail | null> {
  const payload: Record<string, unknown> = {};
  if (patch.paymentStatus !== undefined) {
    payload.payment_status = patch.paymentStatus;
  }
  if (patch.fulfillmentStatus !== undefined) {
    payload.fulfillment_status = patch.fulfillmentStatus;
  }
  if (patch.shippingProvider !== undefined) {
    payload.shipping_provider = patch.shippingProvider;
  }
  if (patch.trackingNumber !== undefined) {
    payload.tracking_number = patch.trackingNumber;
  }
  if (patch.staffNotes !== undefined) {
    payload.staff_notes = patch.staffNotes;
  }

  if (Object.keys(payload).length === 0) {
    return getAdminOrderDetailByOrderId(orderId);
  }

  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("orders")
    .update(payload)
    .eq("order_id", orderId)
    .select(ORDER_DETAIL_WITH_ITEMS_SELECT)
    .maybeSingle();

  if (error) {
    console.error(
      "Order operational update failed",
      extractSafeDatabaseDiagnostics(error, "update-order-operational")
    );
    if (error.code === "23514") {
      throw new ValidationError(
        "The requested status combination is not allowed for this order."
      );
    }
    throw new DatabaseError("Unable to update the order right now.", error);
  }

  if (!data) {
    return null;
  }

  return mapOrderDetailWithItemsRow(data as unknown as OrderDetailWithItemsRow);
}

export async function bulkUpdateEligibleOrders(
  orderIds: readonly string[],
  patch: { paymentStatus?: PaymentStatus; fulfillmentStatus?: FulfillmentStatus }
): Promise<void> {
  if (orderIds.length === 0) return;

  const payload: Record<string, unknown> = {};
  if (patch.paymentStatus !== undefined) {
    payload.payment_status = patch.paymentStatus;
  }
  if (patch.fulfillmentStatus !== undefined) {
    payload.fulfillment_status = patch.fulfillmentStatus;
  }
  if (Object.keys(payload).length === 0) return;

  const client = getSupabaseServiceClient();
  const { error } = await client
    .from("orders")
    .update(payload)
    .in("order_id", Array.from(orderIds));

  if (error) {
    console.error(
      "Bulk order status update failed",
      extractSafeDatabaseDiagnostics(error, "bulk-update-orders")
    );
    if (error.code === "23514") {
      throw new ValidationError(
        "One or more target orders failed status transition constraints."
      );
    }
    throw new DatabaseError("Unable to apply bulk status update right now.", error);
  }
}
