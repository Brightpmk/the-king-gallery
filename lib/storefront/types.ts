import type {
  ImageAspectRatio,
  ImageFitMode,
  QuantityDiscountConfig,
  ShippingRateConfig,
  SizeSurchargeMap
} from "@/lib/domain/catalog";
import type { FulfillmentStatus, PaymentStatus } from "@/lib/domain/orders";
import type { DeliveryMethod } from "@/lib/domain/pricing";
import type { JerseySize } from "@/lib/domain/sizes";

/**
 * Explicit public storefront DTOs. Only fields intended for anonymous shoppers
 * are projected; raw database rows, admin metadata, and settings unrelated to
 * browsing are never serialized into storefront client props.
 */

export type StoreUniversity = {
  id: string;
  slug: string;
  nameTh: string;
  nameEn: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
};

export type StoreCollectionSummary = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  coverImageUrl: string | null;
  coverImageAspectRatio: ImageAspectRatio;
  coverImageFit: ImageFitMode;
  productImageAspectRatio: ImageAspectRatio;
  productImageFit: ImageFitMode;
  /** Visible-but-closed collections are displayed yet never purchasable. */
  purchasable: boolean;
};

export type StoreCollectionDetail = StoreCollectionSummary & {
  sizeChartImageUrl: string | null;
};

export type StoreProductSummary = {
  productId: string;
  name: string;
  color: string;
  basePriceThb: number;
  /** Lowest unit price across enabled sizes (base + collection surcharge). */
  fromPriceThb: number;
  /** True when at least one enabled size carries a surcharge. */
  hasSizeSurcharge: boolean;
  coverImageUrl: string | null;
  availableSizes: JerseySize[];
};

export type StoreProductDetail = {
  productId: string;
  name: string;
  color: string;
  description: string | null;
  basePriceThb: number;
  availableSizes: JerseySize[];
  images: string[];
};

export type StoreOrderRules = {
  /** Optional admin business cap; `null` means unlimited. */
  maxOrderQuantity: number | null;
  /** Technical server resource ceiling (not advertised as a commercial cap). */
  serverMaxJerseys: number;
  shippingRates: ShippingRateConfig;
  quantityDiscount: QuantityDiscountConfig;
};

export type StoreHomeView = {
  universities: StoreUniversity[];
};

export type StoreUniversityView = {
  university: StoreUniversity;
  collections: StoreCollectionSummary[];
};

export type StoreCollectionView = {
  university: StoreUniversity;
  collection: StoreCollectionDetail;
  siblings: Array<Pick<StoreCollectionSummary, "slug" | "name" | "purchasable">>;
  sizeSurcharges: SizeSurchargeMap;
  products: StoreProductSummary[];
};

export type StoreProductView = {
  university: StoreUniversity;
  collection: StoreCollectionDetail;
  product: StoreProductDetail;
  sizeSurcharges: SizeSurchargeMap;
  purchasable: boolean;
};

/**
 * Current catalog status for a product referenced by a persisted cart line.
 * Used to reconcile stale carts against the authoritative live catalog.
 */
export type StoreCartProductStatus =
  | {
      status: "available" | "closed";
      productId: string;
      name: string;
      color: string;
      basePriceThb: number;
      availableSizes: JerseySize[];
      sizeSurcharges: SizeSurchargeMap;
      coverImageUrl: string | null;
      collection: { id: string; slug: string; name: string };
      university: { id: string; slug: string; nameEn: string; nameTh: string };
    }
  | { status: "unavailable"; productId: string };

export type StoreCartValidationResponse = {
  ok: true;
  rules: StoreOrderRules;
  products: Record<string, StoreCartProductStatus>;
};

export type StorePaymentInfo = {
  qrImageUrl: string | null;
  payeeName: string | null;
  accountLabel: string | null;
  instructions: string | null;
};

export type StorePickupPoint = {
  id: string;
  label: string;
  locationInstructions: string;
};

export type StoreCheckoutContextResponse = {
  ok: true;
  rules: StoreOrderRules;
  payment: StorePaymentInfo;
  pickupPoints: StorePickupPoint[];
};

export type StoreOrderQuoteBreakdown = {
  itemCount: number;
  merchandiseSubtotalThb: number;
  discountThb: number;
  netMerchandiseThb: number;
  shippingFeeThb: number;
  totalThb: number;
};

export type StoreConfirmedOrderItem = {
  itemId: string;
  sequenceNumber: number;
  collectionName: string;
  productId: string;
  productName: string;
  color: string;
  size: JerseySize;
  printedName: string;
  printedNumber: string;
  unitPriceThb: number;
  sizeSurchargeThb: number;
};

export type StoreConfirmedOrder = {
  outcome: "created" | "replayed";
  orderId: string;
  createdAt: string;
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
  items: StoreConfirmedOrderItem[];
};
