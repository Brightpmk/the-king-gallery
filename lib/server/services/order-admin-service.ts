import "server-only";

import type {
  AdminOrderDetail,
  AdminOrderListFilters,
  AdminOrderListResponse,
  BulkOrderSkippedTarget,
  BulkOrderUpdateResult
} from "@/lib/admin/orders";
import {
  FULFILLMENT_STATUSES,
  PAYMENT_STATUSES,
  canSetFulfillmentStatus,
  isFulfillmentStatusCompatibleWithDelivery,
  type FulfillmentStatus,
  type PaymentStatus
} from "@/lib/domain/orders";
import { NotFoundError, ValidationError } from "@/lib/server/errors";
import {
  deleteOrderWithSlipCleanup,
  type DeleteOrderWithCleanupResult
} from "@/lib/server/services/order-service";
import {
  bulkUpdateEligibleOrders,
  getAdminOrderDetailByOrderId,
  getOrderOperationalMetaByOrderId,
  getOrdersStatusMetaByOrderIds,
  listAdminOrdersPage,
  listOrderSnapshotUniversities,
  updateOrderOperationalColumns,
  type OrderOperationalPatch
} from "@/lib/server/supabase/order-admin-repository";

const ORDER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/;
const MAX_BULK_ORDER_IDS = 100;
const MAX_SHIPPING_PROVIDER_LENGTH = 80;
const MAX_TRACKING_NUMBER_LENGTH = 120;
const MAX_STAFF_NOTES_LENGTH = 1000;

const paymentSet = new Set<string>(PAYMENT_STATUSES);
const fulfillmentSet = new Set<string>(FULFILLMENT_STATUSES);

function assertValidOrderId(orderId: string): string {
  const trimmed = orderId.trim();
  if (!ORDER_ID_PATTERN.test(trimmed)) {
    throw new ValidationError("Invalid order identifier.");
  }
  return trimmed;
}

export function isPaymentStatus(value: unknown): value is PaymentStatus {
  return typeof value === "string" && paymentSet.has(value);
}

export function isFulfillmentStatus(value: unknown): value is FulfillmentStatus {
  return typeof value === "string" && fulfillmentSet.has(value);
}

export async function listAdminOrdersWithFilters(
  filters: AdminOrderListFilters = {},
  options: { includeUniversities?: boolean } = {}
): Promise<AdminOrderListResponse> {
  const includeUniversities = options.includeUniversities ?? true;
  if (!includeUniversities) {
    const pageData = await listAdminOrdersPage(filters);
    return {
      ok: true,
      ...pageData,
      universities: []
    };
  }

  const [pageData, universities] = await Promise.all([
    listAdminOrdersPage(filters),
    listOrderSnapshotUniversities()
  ]);

  return {
    ok: true,
    ...pageData,
    universities
  };
}

export async function getAdminOrderDetail(
  rawOrderId: string
): Promise<AdminOrderDetail> {
  const orderId = assertValidOrderId(rawOrderId);
  const detail = await getAdminOrderDetailByOrderId(orderId);
  if (!detail) {
    throw new NotFoundError("Order not found.");
  }
  return detail;
}

export type UpdateAdminOrderInput = {
  paymentStatus?: unknown;
  fulfillmentStatus?: unknown;
  shippingProvider?: unknown;
  trackingNumber?: unknown;
  staffNotes?: unknown;
};

/**
 * Validates and applies mutable operational updates (payment status,
 * fulfillment status, carrier/tracking, staff notes).
 *
 * Strictly enforces:
 * - Only verified, non-cancelled orders may enter production or fulfillment.
 * - Delivery-compatible fulfillment statuses (no `shipped` on pickup; no
 *   `ready_for_pickup` on shipping).
 * - Customer details, personalization, and financial snapshots are immutable.
 */
export async function updateAdminOrder(
  rawOrderId: string,
  input: UpdateAdminOrderInput
): Promise<AdminOrderDetail> {
  const orderId = assertValidOrderId(rawOrderId);
  const existing = await getOrderOperationalMetaByOrderId(orderId);
  if (!existing) {
    throw new NotFoundError("Order not found.");
  }

  const patch: OrderOperationalPatch = {};
  const fieldErrors: Record<string, string> = {};

  if (input.paymentStatus !== undefined) {
    if (!isPaymentStatus(input.paymentStatus)) {
      fieldErrors.paymentStatus = "Invalid payment status.";
    } else {
      patch.paymentStatus = input.paymentStatus;
    }
  }

  if (input.fulfillmentStatus !== undefined) {
    if (!isFulfillmentStatus(input.fulfillmentStatus)) {
      fieldErrors.fulfillmentStatus = "Invalid fulfillment status.";
    } else {
      patch.fulfillmentStatus = input.fulfillmentStatus;
    }
  }

  if (input.shippingProvider !== undefined) {
    if (input.shippingProvider === null || input.shippingProvider === "") {
      patch.shippingProvider = null;
    } else if (typeof input.shippingProvider !== "string") {
      fieldErrors.shippingProvider = "Shipping carrier must be text.";
    } else {
      const trimmed = input.shippingProvider.trim();
      if (trimmed.length > MAX_SHIPPING_PROVIDER_LENGTH) {
        fieldErrors.shippingProvider = `Shipping carrier must be ${MAX_SHIPPING_PROVIDER_LENGTH} characters or fewer.`;
      } else if (existing.deliveryMethod === "pickup" && trimmed.length > 0) {
        fieldErrors.shippingProvider =
          "Pickup orders do not use a shipping carrier.";
      } else {
        patch.shippingProvider = trimmed.length > 0 ? trimmed : null;
      }
    }
  }

  if (input.trackingNumber !== undefined) {
    if (input.trackingNumber === null || input.trackingNumber === "") {
      patch.trackingNumber = null;
    } else if (typeof input.trackingNumber !== "string") {
      fieldErrors.trackingNumber = "Tracking number must be text.";
    } else {
      const trimmed = input.trackingNumber.trim();
      if (trimmed.length > MAX_TRACKING_NUMBER_LENGTH) {
        fieldErrors.trackingNumber = `Tracking number must be ${MAX_TRACKING_NUMBER_LENGTH} characters or fewer.`;
      } else if (existing.deliveryMethod === "pickup" && trimmed.length > 0) {
        fieldErrors.trackingNumber =
          "Pickup orders do not use a shipping tracking number.";
      } else {
        patch.trackingNumber = trimmed.length > 0 ? trimmed : null;
      }
    }
  }

  if (input.staffNotes !== undefined) {
    if (input.staffNotes === null || input.staffNotes === "") {
      patch.staffNotes = null;
    } else if (typeof input.staffNotes !== "string") {
      fieldErrors.staffNotes = "Staff notes must be text.";
    } else {
      const trimmed = input.staffNotes.trim();
      if (trimmed.length > MAX_STAFF_NOTES_LENGTH) {
        fieldErrors.staffNotes = `Staff notes must be ${MAX_STAFF_NOTES_LENGTH} characters or fewer.`;
      } else {
        patch.staffNotes = trimmed.length > 0 ? trimmed : null;
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ValidationError(
      "Please check the highlighted order fields.",
      fieldErrors
    );
  }

  if (Object.keys(patch).length === 0) {
    throw new ValidationError("No mutable order fields were provided.");
  }

  const nextPaymentStatus = patch.paymentStatus ?? existing.paymentStatus;
  const nextFulfillmentStatus =
    patch.fulfillmentStatus ?? existing.fulfillmentStatus;

  if (
    !isFulfillmentStatusCompatibleWithDelivery(
      nextFulfillmentStatus,
      existing.deliveryMethod
    )
  ) {
    throw new ValidationError(
      existing.deliveryMethod === "pickup"
        ? "Pickup orders cannot be marked as Shipped."
        : "Shipping orders cannot be marked as Ready for Pickup.",
      { fulfillmentStatus: "Incompatible fulfillment status for delivery method." }
    );
  }

  if (
    !canSetFulfillmentStatus(
      nextPaymentStatus,
      nextFulfillmentStatus,
      existing.deliveryMethod
    )
  ) {
    throw new ValidationError(
      "Only orders with verified payment may progress into production or fulfillment. Set fulfillment back to New or Cancelled before un-verifying payment.",
      {
        fulfillmentStatus:
          "Payment must be Verified before advancing production or fulfillment."
      }
    );
  }

  const updated = await updateOrderOperationalColumns(orderId, patch);
  if (!updated) {
    throw new NotFoundError("Order not found.");
  }
  return updated;
}

/**
 * Validates every target order individually before applying a bulk status
 * update. Never silently updates ineligible targets; reports exact updated and
 * skipped orders with clear reasons.
 */
export async function bulkUpdateAdminOrders(input: {
  orderIds: unknown;
  paymentStatus?: unknown;
  fulfillmentStatus?: unknown;
}): Promise<BulkOrderUpdateResult> {
  if (!Array.isArray(input.orderIds) || input.orderIds.length === 0) {
    throw new ValidationError("Select at least one order to update.");
  }

  const uniqueIds = Array.from(
    new Set(
      input.orderIds
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.trim())
        .filter((id) => ORDER_ID_PATTERN.test(id))
    )
  );

  if (uniqueIds.length === 0) {
    throw new ValidationError("No valid order identifiers were provided.");
  }
  if (uniqueIds.length > MAX_BULK_ORDER_IDS) {
    throw new ValidationError(
      `Bulk updates are limited to ${MAX_BULK_ORDER_IDS} orders per action.`
    );
  }

  const nextPayment =
    input.paymentStatus !== undefined && input.paymentStatus !== ""
      ? input.paymentStatus
      : undefined;
  const nextFulfillment =
    input.fulfillmentStatus !== undefined && input.fulfillmentStatus !== ""
      ? input.fulfillmentStatus
      : undefined;

  if (nextPayment === undefined && nextFulfillment === undefined) {
    throw new ValidationError(
      "Select a target payment status and/or fulfillment status."
    );
  }
  if (nextPayment !== undefined && !isPaymentStatus(nextPayment)) {
    throw new ValidationError("Invalid target payment status.");
  }
  if (nextFulfillment !== undefined && !isFulfillmentStatus(nextFulfillment)) {
    throw new ValidationError("Invalid target fulfillment status.");
  }

  const metaByOrderId = await getOrdersStatusMetaByOrderIds(uniqueIds);
  const eligibleIds: string[] = [];
  const skipped: BulkOrderSkippedTarget[] = [];

  for (const orderId of uniqueIds) {
    const meta = metaByOrderId.get(orderId);
    if (!meta) {
      skipped.push({ orderId, reason: "Order not found." });
      continue;
    }

    const effectivePayment = nextPayment ?? meta.paymentStatus;
    const effectiveFulfillment = nextFulfillment ?? meta.fulfillmentStatus;

    if (
      meta.fulfillmentStatus === "cancelled" &&
      nextFulfillment !== undefined &&
      nextFulfillment !== "cancelled" &&
      nextFulfillment !== "new" &&
      effectivePayment !== "verified"
    ) {
      skipped.push({
        orderId,
        reason: "Cancelled order requires verified payment before advancing."
      });
      continue;
    }

    if (
      !isFulfillmentStatusCompatibleWithDelivery(
        effectiveFulfillment,
        meta.deliveryMethod
      )
    ) {
      skipped.push({
        orderId,
        reason:
          meta.deliveryMethod === "pickup"
            ? "Pickup orders cannot use Shipped status."
            : "Shipping orders cannot use Ready for Pickup status."
      });
      continue;
    }

    if (
      !canSetFulfillmentStatus(
        effectivePayment,
        effectiveFulfillment,
        meta.deliveryMethod
      )
    ) {
      skipped.push({
        orderId,
        reason:
          "Payment must be Verified before advancing production or fulfillment."
      });
      continue;
    }

    eligibleIds.push(orderId);
  }

  if (eligibleIds.length > 0) {
    await bulkUpdateEligibleOrders(eligibleIds, {
      ...(nextPayment !== undefined ? { paymentStatus: nextPayment } : {}),
      ...(nextFulfillment !== undefined
        ? { fulfillmentStatus: nextFulfillment }
        : {})
    });
  }

  return {
    updatedOrderIds: eligibleIds,
    skipped
  };
}

/**
 * Permanently deletes an order and its cascaded item snapshots atomically,
 * followed by best-effort private Blob payment slip cleanup.
 */
export async function permanentlyDeleteAdminOrder(
  rawOrderId: string
): Promise<DeleteOrderWithCleanupResult> {
  const orderId = assertValidOrderId(rawOrderId);
  const deleted = await deleteOrderWithSlipCleanup(orderId);
  if (!deleted) {
    throw new NotFoundError("Order not found.");
  }
  return deleted;
}
