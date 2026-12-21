import "server-only";

import {
  normalizeTrackingName,
  normalizeTrackingPhone,
  type FulfillmentStatus,
  type OrderPersistenceConfirmation,
  type PaymentStatus,
  type PublicTrackingOrderDto,
  type PublicTrackingOrderItemDto,
  type ValidatedOrderSnapshot
} from "@/lib/domain/orders";
import type { DeliveryMethod } from "@/lib/domain/pricing";
import { isJerseySize } from "@/lib/domain/sizes";
import {
  ConflictError,
  DatabaseError,
  QuoteChangedError,
  ValidationError,
  extractSafeDatabaseDiagnostics
} from "@/lib/server/errors";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";

type CreateOrderRpcResponse = {
  outcome: "created" | "replayed";
  order: {
    id: string;
    order_id: string;
    created_at: string;
    item_count: number;
    merchandise_subtotal_thb: number;
    discount_thb: number;
    net_merchandise_thb: number;
    shipping_fee_thb: number;
    total_thb: number;
    payment_status: PaymentStatus;
    fulfillment_status: FulfillmentStatus;
  };
};

type ExistingSubmissionRow = {
  id: string;
  order_id: string;
  request_fingerprint: string;
  created_at: string;
  item_count: number;
  merchandise_subtotal_thb: number;
  discount_thb: number;
  net_merchandise_thb: number;
  shipping_fee_thb: number;
  total_thb: number;
  payment_status: PaymentStatus;
  fulfillment_status: FulfillmentStatus;
};

type PublicTrackingOrderRow = {
  id: string;
  order_id: string;
  created_at: string;
  university_name_th_snapshot: string;
  university_name_en_snapshot: string;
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
  shipping_provider: string | null;
  tracking_number: string | null;
};

type PublicTrackingItemRow = {
  order_uuid: string;
  item_id: string;
  sequence_number: number;
  collection_name_snapshot: string;
  product_name_snapshot: string;
  color_snapshot: string;
  size: string;
  printed_name: string;
  printed_number: string;
  quantity: 1;
  unit_price_thb: number;
  line_total_thb: number;
};

export type ExistingSubmissionLookup = {
  requestFingerprint: string;
  confirmation: OrderPersistenceConfirmation;
};

/**
 * Looks up an already-committed order by its durable `submission_key`.
 * Used before slip upload to avoid unnecessary duplicate uploads and after an
 * uncertain RPC timeout so compensating cleanup never deletes a committed slip.
 */
export async function findOrderBySubmissionKey(
  submissionKey: string
): Promise<ExistingSubmissionLookup | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("orders")
    .select(
      [
        "id",
        "order_id",
        "request_fingerprint",
        "created_at",
        "item_count",
        "merchandise_subtotal_thb",
        "discount_thb",
        "net_merchandise_thb",
        "shipping_fee_thb",
        "total_thb",
        "payment_status",
        "fulfillment_status"
      ].join(", ")
    )
    .eq("submission_key", submissionKey)
    .maybeSingle();

  if (error) {
    console.error(
      "Submission lookup failed",
      extractSafeDatabaseDiagnostics(error, "find-order-by-submission-key")
    );
    throw new DatabaseError("Unable to verify submission state right now.", error);
  }

  if (!data) {
    return null;
  }

  const row = data as unknown as ExistingSubmissionRow;
  return {
    requestFingerprint: row.request_fingerprint,
    confirmation: {
      outcome: "replayed",
      id: row.id,
      orderId: row.order_id,
      createdAt: row.created_at,
      itemCount: row.item_count,
      merchandiseSubtotalThb: row.merchandise_subtotal_thb,
      discountThb: row.discount_thb,
      netMerchandiseThb: row.net_merchandise_thb,
      shippingFeeThb: row.shipping_fee_thb,
      totalThb: row.total_thb,
      paymentStatus: row.payment_status,
      fulfillmentStatus: row.fulfillment_status
    }
  };
}

/**
 * Persists an order and all individual jersey snapshot items in a single
 * atomic PostgreSQL transaction via `create_order_with_items`.
 */
export async function createOrderWithItemsAtomic(
  snapshot: ValidatedOrderSnapshot,
  slipFileId: string,
  uploadId?: string
): Promise<OrderPersistenceConfirmation> {
  const client = getSupabaseServiceClient();

  const pOrder = {
    order_id: snapshot.orderId,
    submission_key: snapshot.submissionKey,
    request_fingerprint: snapshot.requestFingerprint,
    expected_settings_version: snapshot.expectedSettingsVersion,
    created_at: snapshot.createdAt,
    full_name: snapshot.fullName,
    phone: snapshot.phone,
    instagram: snapshot.instagram,
    university_id_snapshot: snapshot.universityIdSnapshot,
    delivery_method: snapshot.deliveryMethod,
    shipping_address: snapshot.shippingAddress,
    pickup_point_id_snapshot: snapshot.pickupPointIdSnapshot,
    item_count: snapshot.itemCount,
    merchandise_subtotal_thb: snapshot.merchandiseSubtotalThb,
    discount_thb: snapshot.discountThb,
    shipping_fee_thb: snapshot.shippingFeeThb,
    total_thb: snapshot.totalThb,
    transfer_at: snapshot.transferAt,
    slip_file_id: slipFileId
  };

  const pItems = snapshot.items.map((item) => ({
    item_id: item.itemId,
    sequence_number: item.sequenceNumber,
    collection_id_snapshot: item.collectionIdSnapshot,
    product_uuid_snapshot: item.productUuidSnapshot,
    size: item.size,
    printed_name: item.printedName,
    printed_number: item.printedNumber,
    quantity: item.quantity,
    base_price_thb: item.basePriceThb,
    size_surcharge_thb: item.sizeSurchargeThb,
    unit_price_thb: item.unitPriceThb,
    line_total_thb: item.lineTotalThb
  }));

  const { data, error } = await (uploadId
    ? client.rpc("create_order_with_payment_upload", {
        p_order: pOrder,
        p_items: pItems,
        p_upload_id: uploadId
      })
    : client.rpc("create_order_with_items", { p_order: pOrder, p_items: pItems }));

  if (error) {
    const diagnostics = extractSafeDatabaseDiagnostics(
      error,
      "create-order-with-items"
    );
    console.error("Atomic order creation failed", diagnostics);

    if (error.message?.includes("submission_key_conflict") || error.code === "23505") {
      throw new ConflictError(
        "รหัสการส่งคำสั่งซื้อนี้ถูกใช้งานแล้ว กรุณาตรวจสอบรายการและส่งใหม่อีกครั้ง"
      );
    }

    if (error.message?.includes("stale_catalog_quote")) {
      throw new QuoteChangedError(
        "ราคา สินค้า หรือเงื่อนไขการจัดส่งมีการเปลี่ยนแปลง กรุณาตรวจสอบยอดชำระล่าสุดอีกครั้งก่อนยืนยัน"
      );
    }

    if (error.message?.includes("payment_upload_unavailable")) {
      const message = "สลิปการชำระเงินหมดอายุหรือไม่พร้อมใช้งาน กรุณาอัปโหลดอีกครั้ง";
      throw new ValidationError(message, { slip: message });
    }

    if (error.code === "23514" || error.code === "22023") {
      throw new ValidationError(
        "ข้อมูลคำสั่งซื้อไม่ถูกต้องหรือไม่ครบถ้วน กรุณาตรวจสอบอีกครั้ง"
      );
    }

    throw new DatabaseError(
      "ไม่สามารถบันทึกคำสั่งซื้อได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง",
      error
    );
  }

  const parsed = data as CreateOrderRpcResponse | null;
  if (!parsed || !parsed.order) {
    throw new DatabaseError("Order persistence returned an empty response.");
  }

  return {
    outcome: parsed.outcome,
    id: parsed.order.id,
    orderId: parsed.order.order_id,
    createdAt: parsed.order.created_at,
    itemCount: parsed.order.item_count,
    merchandiseSubtotalThb: parsed.order.merchandise_subtotal_thb,
    discountThb: parsed.order.discount_thb,
    netMerchandiseThb: parsed.order.net_merchandise_thb,
    shippingFeeThb: parsed.order.shipping_fee_thb,
    totalThb: parsed.order.total_thb,
    paymentStatus: parsed.order.payment_status,
    fulfillmentStatus: parsed.order.fulfillment_status
  };
}

export type DeleteOrderAtomicResult = {
  deletedOrderId: string;
  deletedSlipFileId: string | null;
  deletedItemCount: number;
};

/**
 * Permanently deletes an order and its cascaded item rows atomically, returning
 * the opaque private slip reference for post-commit Blob cleanup.
 */
export async function deleteOrderByOrderIdAtomic(
  orderId: string
): Promise<DeleteOrderAtomicResult | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client.rpc("delete_order_by_order_id", {
    p_order_id: orderId
  });

  if (error) {
    console.error(
      "Atomic order deletion failed",
      extractSafeDatabaseDiagnostics(error, "delete-order-by-order-id")
    );
    throw new DatabaseError("Unable to delete the order right now.", error);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return null;
  }

  return {
    deletedOrderId: String(row.deleted_order_id),
    deletedSlipFileId:
      typeof row.deleted_slip_file_id === "string"
        ? row.deleted_slip_file_id
        : null,
    deletedItemCount: Number(row.deleted_item_count ?? 0)
  };
}

export type PublicTrackingLookupResult = {
  orders: PublicTrackingOrderDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasMore: boolean;
};

/**
 * Exact-match public order tracking using normalized search columns with
 * bounded pagination and strict DTO projection (never selects or exposes
 * customer contact info, shipping address, staff notes, or slip_file_id).
 */
export async function findOrdersForPublicTracking(params: {
  mode: "full_name" | "phone";
  query: string;
  page?: number;
  pageSize?: number;
}): Promise<PublicTrackingLookupResult> {
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(20, Math.max(1, Math.floor(params.pageSize ?? 10)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const normalized =
    params.mode === "full_name"
      ? normalizeTrackingName(params.query)
      : normalizeTrackingPhone(params.query);

  if (!normalized) {
    return { orders: [], page, pageSize, totalCount: 0, hasMore: false };
  }

  const column =
    params.mode === "full_name" ? "full_name_search" : "phone_search";

  const client = getSupabaseServiceClient();
  const { data: orderRows, error: ordersError, count } = await client
    .from("orders")
    .select(
      [
        "id",
        "order_id",
        "created_at",
        "university_name_th_snapshot",
        "university_name_en_snapshot",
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
        "shipping_provider",
        "tracking_number"
      ].join(", "),
      { count: "exact" }
    )
    .eq(column, normalized)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  if (ordersError) {
    console.error(
      "Public tracking lookup failed",
      extractSafeDatabaseDiagnostics(ordersError, "public-tracking-orders")
    );
    throw new DatabaseError("Unable to search orders right now.", ordersError);
  }

  const matchedOrders = (orderRows ?? []) as unknown as PublicTrackingOrderRow[];
  const totalCount = count ?? matchedOrders.length;

  if (matchedOrders.length === 0) {
    return {
      orders: [],
      page,
      pageSize,
      totalCount,
      hasMore: false
    };
  }

  const orderUuids = matchedOrders.map((o) => o.id);
  const { data: itemRows, error: itemsError } = await client
    .from("order_items")
    .select(
      [
        "order_uuid",
        "item_id",
        "sequence_number",
        "collection_name_snapshot",
        "product_name_snapshot",
        "color_snapshot",
        "size",
        "printed_name",
        "printed_number",
        "quantity",
        "unit_price_thb",
        "line_total_thb"
      ].join(", ")
    )
    .in("order_uuid", orderUuids)
    .order("sequence_number", { ascending: true });

  if (itemsError) {
    console.error(
      "Public tracking items lookup failed",
      extractSafeDatabaseDiagnostics(itemsError, "public-tracking-items")
    );
    throw new DatabaseError("Unable to load order items right now.", itemsError);
  }

  const itemsByOrder = new Map<string, PublicTrackingOrderItemDto[]>();
  for (const row of (itemRows ?? []) as unknown as PublicTrackingItemRow[]) {
    if (!isJerseySize(row.size)) {
      continue;
    }
    const list = itemsByOrder.get(row.order_uuid) ?? [];
    list.push({
      itemId: row.item_id,
      sequenceNumber: row.sequence_number,
      collectionName: row.collection_name_snapshot,
      productName: row.product_name_snapshot,
      color: row.color_snapshot,
      size: row.size,
      printedName: row.printed_name,
      printedNumber: row.printed_number,
      quantity: 1,
      unitPriceThb: row.unit_price_thb,
      lineTotalThb: row.line_total_thb
    });
    itemsByOrder.set(row.order_uuid, list);
  }

  const projected: PublicTrackingOrderDto[] = matchedOrders.map((row) => ({
    orderId: row.order_id,
    createdAt: row.created_at,
    universityNameTh: row.university_name_th_snapshot,
    universityNameEn: row.university_name_en_snapshot,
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
    shippingProvider:
      row.delivery_method === "shipping" ? row.shipping_provider : null,
    trackingNumber:
      row.delivery_method === "shipping" ? row.tracking_number : null,
    items: itemsByOrder.get(row.id) ?? []
  }));

  return {
    orders: projected,
    page,
    pageSize,
    totalCount,
    hasMore: from + projected.length < totalCount
  };
}

/**
 * Resolves the opaque private payment slip reference for a single order.
 * Strictly for authenticated staff verification routes; never exposed publicly.
 */
export async function findOrderSlipRefByOrderId(
  orderId: string
): Promise<{ orderId: string; slipFileId: string | null } | null> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
    .from("orders")
    .select("order_id, slip_file_id")
    .eq("order_id", orderId)
    .maybeSingle();

  if (error) {
    console.error(
      "Order slip reference lookup failed",
      extractSafeDatabaseDiagnostics(error, "find-order-slip-ref")
    );
    throw new DatabaseError("Unable to load payment slip reference.", error);
  }

  if (!data) {
    return null;
  }

  const row = data as unknown as {
    order_id: string;
    slip_file_id: string | null;
  };
  return {
    orderId: row.order_id,
    slipFileId: typeof row.slip_file_id === "string" ? row.slip_file_id : null
  };
}
