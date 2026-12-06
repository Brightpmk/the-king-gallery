import type { FulfillmentStatus, PaymentStatus } from "@/lib/domain/orders";
import type { JerseySize } from "@/lib/domain/sizes";

export type SalesPaymentScope =
  | "verified_only"
  | "verified_and_pending"
  | "all";

export type SalesSummaryFilters = {
  universityId?: string;
  collectionId?: string;
  productId?: string;
  size?: JerseySize | "all";
  paymentScope?: SalesPaymentScope;
  includeCancelled?: boolean;
  dateFrom?: string;
  dateTo?: string;
};

export type SalesStatusOverview = {
  verifiedActiveOrders: number;
  verifiedActiveJerseys: number;
  verifiedNetMerchandiseThb: number;
  verifiedGrandTotalThb: number;
  pendingReviewOrders: number;
  pendingReviewTotalThb: number;
  rejectedOrders: number;
  cancelledOrders: number;
};

export type SalesUniversityRow = {
  universityId: string;
  universityNameEn: string;
  universityNameTh: string;
  orderCount: number;
  jerseyCount: number;
  merchandiseGrossThb: number;
  discountThb: number;
  netMerchandiseThb: number;
  shippingFeeThb: number;
  grandTotalThb: number;
};

export type SalesCollectionRow = {
  collectionId: string;
  universityId: string;
  universityNameEn: string;
  collectionName: string;
  orderCount: number;
  jerseyCount: number;
  merchandiseGrossThb: number;
};

export type SalesProductRow = {
  productId: string;
  collectionId: string;
  collectionName: string;
  universityNameEn: string;
  productName: string;
  color: string;
  jerseyCount: number;
  merchandiseGrossThb: number;
  sizeQuantities: Record<JerseySize, number>;
};

export type SalesSummaryResponse = {
  ok: true;
  loadedAt: string;
  hasItemLevelSubfilter: boolean;
  scopeDescription: string;
  statusOverview: SalesStatusOverview;
  totals: {
    orderCount: number;
    jerseyCount: number;
    merchandiseGrossThb: number;
    discountThb: number;
    netMerchandiseThb: number;
    shippingFeeThb: number;
    grandTotalThb: number;
  };
  byPaymentStatus: Array<{
    status: PaymentStatus;
    orderCount: number;
    jerseyCount: number;
    grandTotalThb: number;
  }>;
  byFulfillmentStatus: Array<{
    status: FulfillmentStatus;
    orderCount: number;
    jerseyCount: number;
    grandTotalThb: number;
  }>;
  byUniversity: SalesUniversityRow[];
  byCollection: SalesCollectionRow[];
  byProduct: SalesProductRow[];
  bySize: Record<JerseySize, number>;
  options: {
    universities: Array<{ id: string; nameEn: string; nameTh: string }>;
    collections: Array<{ id: string; universityId: string; name: string }>;
    products: Array<{
      productId: string;
      collectionId: string;
      name: string;
      color: string;
    }>;
  };
};
