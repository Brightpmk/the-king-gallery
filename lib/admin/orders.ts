import {
  FULFILLMENT_STATUSES,
  PAYMENT_STATUSES,
  canSetFulfillmentStatus,
  type FulfillmentStatus,
  type PaymentStatus
} from "@/lib/domain/orders";
import type { DeliveryMethod } from "@/lib/domain/pricing";
import type { JerseySize } from "@/lib/domain/sizes";

export type AdminOrderSort =
  | "created_desc"
  | "created_asc"
  | "total_desc"
  | "total_asc";

export type AdminOrderListFilters = {
  search?: string;
  paymentStatus?: PaymentStatus | "all";
  fulfillmentStatus?: FulfillmentStatus | "all";
  deliveryMethod?: DeliveryMethod | "all";
  universityId?: string;
  dateFrom?: string;
  dateTo?: string;
  sort?: AdminOrderSort;
  page?: number;
  pageSize?: number;
};

export type AdminOrderUniversityOption = {
  id: string;
  nameEn: string;
  nameTh: string;
};

export type AdminOrderListItem = {
  id: string;
  orderId: string;
  createdAt: string;
  updatedAt: string;
  fullName: string;
  phone: string;
  instagram: string | null;
  universityId: string;
  universityNameEn: string;
  universityNameTh: string;
  deliveryMethod: DeliveryMethod;
  pickupPointLabel: string | null;
  itemCount: number;
  merchandiseSubtotalThb: number;
  discountThb: number;
  netMerchandiseThb: number;
  shippingFeeThb: number;
  totalThb: number;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  transferAt: string;
  shippingProvider: string | null;
  trackingNumber: string | null;
};

export type AdminOrderItemRecord = {
  id: string;
  itemId: string;
  sequenceNumber: number;
  collectionId: string;
  collectionSlug: string;
  collectionName: string;
  productUuid: string;
  productId: string;
  productName: string;
  color: string;
  size: JerseySize;
  printedName: string;
  printedNumber: string;
  quantity: 1;
  basePriceThb: number;
  sizeSurchargeThb: number;
  unitPriceThb: number;
  lineTotalThb: number;
};

export type AdminOrderDetail = AdminOrderListItem & {
  shippingAddress: string | null;
  pickupPointId: string | null;
  pickupPointLocation: string | null;
  shippingFirstRateSnapshotThb: number;
  shippingAdditionalRateSnapshotThb: number;
  quantityDiscountApplied: boolean;
  quantityDiscountMinQtySnapshot: number | null;
  quantityDiscountAmountSnapshotThb: number | null;
  staffNotes: string | null;
  hasPaymentSlip: boolean;
  items: AdminOrderItemRecord[];
};

export type AdminOrderListResponse = {
  ok: true;
  orders: AdminOrderListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  universities: AdminOrderUniversityOption[];
};

export type BulkOrderSkippedTarget = {
  orderId: string;
  reason: string;
};

export type BulkOrderUpdateResult = {
  updatedOrderIds: string[];
  skipped: BulkOrderSkippedTarget[];
};

export const ADMIN_PAYMENT_LABELS: Record<PaymentStatus, string> = {
  pending: "Pending",
  verified: "Verified",
  review_required: "Review Required",
  rejected: "Rejected"
};

export const ADMIN_FULFILLMENT_LABELS: Record<FulfillmentStatus, string> = {
  new: "New",
  in_production: "In Production",
  ready_for_fulfillment: "Ready for Fulfillment",
  shipped: "Shipped",
  ready_for_pickup: "Ready for Pickup",
  completed: "Completed",
  cancelled: "Cancelled"
};

export const ADMIN_PAYMENT_STATUS_LIST = PAYMENT_STATUSES;
export const ADMIN_FULFILLMENT_STATUS_LIST = FULFILLMENT_STATUSES;

export function getAllowedFulfillmentStatuses(
  paymentStatus: PaymentStatus,
  deliveryMethod: DeliveryMethod
): FulfillmentStatus[] {
  return FULFILLMENT_STATUSES.filter((status) =>
    canSetFulfillmentStatus(paymentStatus, status, deliveryMethod)
  );
}

export function getAdminPaymentBadgeClass(status: PaymentStatus): string {
  switch (status) {
    case "verified":
      return "admin-badge admin-badge-ok";
    case "rejected":
      return "admin-badge admin-badge-bad";
    case "review_required":
      return "admin-badge admin-badge-warn";
    default:
      return "admin-badge admin-badge-muted";
  }
}

export function getAdminFulfillmentBadgeClass(
  status: FulfillmentStatus
): string {
  switch (status) {
    case "completed":
      return "admin-badge admin-badge-ok";
    case "cancelled":
      return "admin-badge admin-badge-bad";
    case "in_production":
    case "ready_for_fulfillment":
    case "shipped":
    case "ready_for_pickup":
      return "admin-badge";
    default:
      return "admin-badge admin-badge-muted";
  }
}
