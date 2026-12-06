import type { FulfillmentStatus, PaymentStatus } from "@/lib/domain/orders";
import type { JerseySize } from "@/lib/domain/sizes";

export type ProductionPaymentScope = "verified_only" | "all_non_rejected" | "all";
export type ProductionFulfillmentFilter =
  | "all_active"
  | "all"
  | FulfillmentStatus;

export type ProductionFilters = {
  search?: string;
  universityId?: string;
  collectionId?: string;
  productId?: string;
  size?: JerseySize | "all";
  paymentScope?: ProductionPaymentScope;
  fulfillmentStatus?: ProductionFulfillmentFilter;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
};

export type ProductionJerseyRow = {
  itemId: string;
  orderId: string;
  orderCreatedAt: string;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  sequenceNumber: number;
  universityId: string;
  universityNameEn: string;
  universityNameTh: string;
  collectionId: string;
  collectionName: string;
  productId: string;
  productName: string;
  color: string;
  size: JerseySize;
  printedName: string;
  printedNumber: string;
};

export type ProductionFilterOptions = {
  universities: Array<{ id: string; nameEn: string; nameTh: string }>;
  collections: Array<{ id: string; universityId: string; name: string }>;
  products: Array<{
    productId: string;
    collectionId: string;
    name: string;
    color: string;
  }>;
};

export type ProductionListResponse = {
  ok: true;
  rows: ProductionJerseyRow[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  orderCount: number;
  options: ProductionFilterOptions;
};
