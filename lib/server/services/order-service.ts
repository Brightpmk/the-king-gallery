import "server-only";

import {
  isPickupPointEligible,
  isProductPurchasable,
  resolveSizeSurchargeMap
} from "@/lib/domain/catalog";
import {
  SERVER_MAX_JERSEYS_PER_ORDER_CEILING,
  validateJerseyCustomization
} from "@/lib/domain/customization";
import {
  SUBMISSION_KEY_PATTERN,
  parseBangkokTransferDateTime,
  type OrderItemSnapshot,
  type OrderPersistenceConfirmation,
  type OrderSubmissionDraft,
  type ValidatedOrderSnapshot
} from "@/lib/domain/orders";
import {
  calculateOrderPricing,
  type JerseyPricingInput
} from "@/lib/domain/pricing";
import {
  ConflictError,
  QuoteChangedError,
  ValidationError
} from "@/lib/server/errors";
import {
  computeOrderRequestFingerprint,
  createServerOrderId,
  createServerOrderItemId
} from "@/lib/server/orders/order-id";
import {
  VercelBlobPaymentSlipStorage,
  isBlobSlipReference,
  type PaymentSlipUploadInput,
  type PrivatePaymentSlipStorage
} from "@/lib/server/storage/private-slip-blob";
import {
  getOrderCatalogProductsByPublicIds,
  getPickupPointById,
  getStoreSettings,
  getUniversityBySlug
} from "@/lib/server/supabase/catalog-repository";
import {
  createOrderWithItemsAtomic,
  deleteOrderByOrderIdAtomic,
  findOrderBySubmissionKey,
  type DeleteOrderAtomicResult,
  type ExistingSubmissionLookup
} from "@/lib/server/supabase/order-repository";

const MAX_FULL_NAME_LENGTH = 120;
const MAX_PHONE_LENGTH = 32;
const MAX_INSTAGRAM_LENGTH = 64;
const MAX_ADDRESS_LENGTH = 600;

export type PreparedOrderSubmission = {
  snapshot: ValidatedOrderSnapshot;
  existingSubmission: ExistingSubmissionLookup | null;
};

/**
 * Authoritatively validates a guest order draft against live Supabase catalog,
 * active hierarchy, delivery/pickup eligibility, per-jersey customization,
 * quantity caps, and current store settings — then builds an immutable server
 * order snapshot with deterministic integer-THB pricing.
 *
 * Fetches settings, university, optional pickup point, joined catalog
 * products/collections/surcharges, and submission-key idempotency state in one
 * parallel Supabase round trip.
 *
 * Client-submitted prices, surcharges, discounts, shipping fees, and totals
 * are NEVER trusted.
 */
export async function prepareAuthoritativeOrderSubmission(
  draft: OrderSubmissionDraft,
  now = new Date()
): Promise<PreparedOrderSubmission> {
  const fieldErrors: Record<string, string> = {};

  const submissionKey = draft.submissionKey.trim();
  if (!SUBMISSION_KEY_PATTERN.test(submissionKey)) {
    fieldErrors.submissionKey = "รหัสยืนยันการส่งคำสั่งซื้อไม่ถูกต้อง";
  }

  const fullName = draft.fullName.trim();
  if (!fullName || fullName.length > MAX_FULL_NAME_LENGTH) {
    fieldErrors.fullName = "กรุณาระบุชื่อ-นามสกุลให้ถูกต้อง";
  }

  const phone = draft.phone.trim();
  const phoneDigits = phone.replace(/[^0-9]+/g, "");
  if (!phone || phone.length > MAX_PHONE_LENGTH || phoneDigits.length < 9) {
    fieldErrors.phone = "กรุณาระบุเบอร์โทรศัพท์ให้ถูกต้อง";
  }

  const instagramRaw = draft.instagram?.trim() ?? "";
  const instagram = instagramRaw.length > 0 ? instagramRaw : null;
  if (instagram && instagram.length > MAX_INSTAGRAM_LENGTH) {
    fieldErrors.instagram = "ชื่อบัญชี Instagram ยาวเกินกำหนด";
  }

  const deliveryMethod = draft.deliveryMethod;
  if (deliveryMethod !== "shipping" && deliveryMethod !== "pickup") {
    fieldErrors.deliveryMethod = "กรุณาเลือกวิธีรับสินค้า";
  }

  const shippingAddressRaw = draft.shippingAddress?.trim() ?? "";
  const shippingAddress =
    deliveryMethod === "shipping" && shippingAddressRaw.length > 0
      ? shippingAddressRaw
      : null;

  if (deliveryMethod === "shipping") {
    if (!shippingAddress) {
      fieldErrors.shippingAddress = "กรุณาระบุที่อยู่สำหรับจัดส่ง";
    } else if (shippingAddress.length > MAX_ADDRESS_LENGTH) {
      fieldErrors.shippingAddress = "ที่อยู่จัดส่งยาวเกินกำหนด";
    }
  }

  const pickupPointId =
    deliveryMethod === "pickup" ? (draft.pickupPointId?.trim() ?? "") : "";
  if (deliveryMethod === "pickup" && !pickupPointId) {
    fieldErrors.pickupPointId = "กรุณาเลือกจุดรับสินค้า";
  }

  const parsedTransfer = parseBangkokTransferDateTime(
    draft.transferDate,
    draft.transferTime
  );
  if (!parsedTransfer.ok) {
    fieldErrors.transferAt = parsedTransfer.message;
  }

  if (!Array.isArray(draft.items) || draft.items.length === 0) {
    fieldErrors.items = "กรุณาเลือกสินค้าอย่างน้อย 1 ตัว";
  } else if (draft.items.length > SERVER_MAX_JERSEYS_PER_ORDER_CEILING) {
    fieldErrors.items =
      `คำสั่งซื้อมีจำนวนเสื้อเกินขีดจำกัดต่อรายการของระบบ (${SERVER_MAX_JERSEYS_PER_ORDER_CEILING} ตัว) กรุณาแบ่งสั่งซื้อหรือติดต่อทีมงานโดยตรง`;
  }

  if (Object.keys(fieldErrors).length > 0 || !parsedTransfer.ok) {
    throw new ValidationError(
      "กรุณาตรวจสอบข้อมูลคำสั่งซื้อให้ครบถ้วนและถูกต้อง",
      fieldErrors
    );
  }

  const requestedProductIds = draft.items.map((item) => item.productId.trim());

  // Execute all authoritative live read queries in a single parallel wave:
  // store settings, target university, optional pickup point, joined
  // products+collections+surcharges, and idempotency submission lookup.
  const [settings, university, pickupPoint, catalogLookup, existingSubmission] =
    await Promise.all([
      getStoreSettings(),
      getUniversityBySlug(draft.universitySlug.trim()),
      deliveryMethod === "pickup"
        ? getPickupPointById(pickupPointId)
        : Promise.resolve(null),
      getOrderCatalogProductsByPublicIds(requestedProductIds),
      findOrderBySubmissionKey(submissionKey)
    ]);

  if (!university || !university.active) {
    throw new ValidationError(
      "มหาวิทยาลัยที่เลือกไม่เปิดรับคำสั่งซื้อในขณะนี้",
      { universitySlug: "มหาวิทยาลัยที่เลือกไม่เปิดรับคำสั่งซื้อในขณะนี้" }
    );
  }

  // Enforce optional business max order quantity if configured by admin.
  if (
    settings.maxOrderQuantity !== null &&
    draft.items.length > settings.maxOrderQuantity
  ) {
    throw new ValidationError(
      `จำกัดจำนวนสูงสุด ${settings.maxOrderQuantity} ตัวต่อคำสั่งซื้อ`,
      { items: `จำกัดจำนวนสูงสุด ${settings.maxOrderQuantity} ตัวต่อคำสั่งซื้อ` }
    );
  }

  // Validate pickup point strictly belongs to the order's university and is active.
  let pickupPointLabelSnapshot: string | null = null;
  let pickupPointLocationSnapshot: string | null = null;
  let pickupPointIdSnapshot: string | null = null;

  if (deliveryMethod === "pickup") {
    if (!pickupPoint || !isPickupPointEligible(pickupPoint, university.id)) {
      throw new ValidationError(
        "จุดรับสินค้าที่เลือกไม่เปิดให้บริการสำหรับมหาวิทยาลัยนี้",
        { pickupPointId: "จุดรับสินค้าที่เลือกไม่เปิดให้บริการสำหรับมหาวิทยาลัยนี้" }
      );
    }
    pickupPointIdSnapshot = pickupPoint.id;
    pickupPointLabelSnapshot = pickupPoint.label;
    pickupPointLocationSnapshot = pickupPoint.locationInstructions;
  }

  const { productsByPublicId, collectionsById, surchargesByCollectionId } =
    catalogLookup;

  const orderId = createServerOrderId(now);
  const pricingInputs: JerseyPricingInput[] = [];
  const itemDraftSnapshots: Array<
    Omit<OrderItemSnapshot, "basePriceThb" | "sizeSurchargeThb" | "unitPriceThb" | "lineTotalThb"> & {
      basePriceThb: number;
    }
  > = [];

  for (let index = 0; index < draft.items.length; index += 1) {
    const rawItem = draft.items[index];
    if (!rawItem) continue;

    const sequenceNumber = index + 1;
    const itemKey = `items.${index}`;
    const product = productsByPublicId.get(rawItem.productId.trim());

    if (!product) {
      fieldErrors[itemKey] = "ไม่พบสินค้าที่เลือกในระบบ";
      continue;
    }

    const collection = collectionsById.get(product.collectionId);
    if (!collection) {
      fieldErrors[itemKey] = "ไม่พบคอลเลกชันของสินค้าที่เลือก";
      continue;
    }

    // Cross-university orders are strictly forbidden.
    if (collection.universityId !== university.id) {
      fieldErrors[itemKey] =
        "ไม่สามารถสั่งซื้อสินค้าจากหลายมหาวิทยาลัยในคำสั่งซื้อเดียวกันได้";
      continue;
    }

    // Active hierarchy check: university, collection, and product must all be active.
    if (!isProductPurchasable(university, collection, product)) {
      fieldErrors[itemKey] =
        "สินค้าหรือคอลเลกชันนี้ปิดรับพรีออเดอร์แล้ว กรุณาอัปเดตตะกร้าสินค้า";
      continue;
    }

    const customization = validateJerseyCustomization(
      {
        size: rawItem.size,
        printedName: rawItem.printedName,
        printedNumber: rawItem.printedNumber
      },
      product.availableSizes
    );

    if (!customization.ok) {
      for (const [subField, message] of Object.entries(customization.fieldErrors)) {
        if (message) {
          fieldErrors[`${itemKey}.${subField}`] = message;
        }
      }
      continue;
    }

    const surcharges =
      surchargesByCollectionId.get(collection.id) ??
      resolveSizeSurchargeMap(null);

    pricingInputs.push({
      basePriceThb: product.basePriceThb,
      size: customization.value.size,
      collectionSizeSurcharges: surcharges
    });

    itemDraftSnapshots.push({
      itemId: createServerOrderItemId(orderId, sequenceNumber),
      sequenceNumber,
      universityIdSnapshot: university.id,
      universityNameThSnapshot: university.nameTh,
      universityNameEnSnapshot: university.nameEn,
      collectionIdSnapshot: collection.id,
      collectionSlugSnapshot: collection.slug,
      collectionNameSnapshot: collection.name,
      productUuidSnapshot: product.id,
      productIdSnapshot: product.productId,
      productNameSnapshot: product.name,
      colorSnapshot: product.color,
      size: customization.value.size,
      printedName: customization.value.printedName,
      printedNumber: customization.value.printedNumber,
      quantity: 1,
      basePriceThb: product.basePriceThb
    });
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ValidationError(
      "รายการสินค้าในตะกร้าบางรายการไม่ถูกต้องหรือปิดรับพรีออเดอร์แล้ว",
      fieldErrors
    );
  }

  const pricing = calculateOrderPricing({
    items: pricingInputs,
    deliveryMethod,
    shippingRates: settings.shippingRates,
    quantityDiscount: settings.quantityDiscount
  });

  const items: OrderItemSnapshot[] = itemDraftSnapshots.map((item, idx) => {
    const priced = pricing.items[idx];
    if (!priced) {
      throw new Error("Priced item count mismatch.");
    }
    return {
      itemId: item.itemId,
      sequenceNumber: item.sequenceNumber,
      universityIdSnapshot: item.universityIdSnapshot,
      universityNameThSnapshot: item.universityNameThSnapshot,
      universityNameEnSnapshot: item.universityNameEnSnapshot,
      collectionIdSnapshot: item.collectionIdSnapshot,
      collectionSlugSnapshot: item.collectionSlugSnapshot,
      collectionNameSnapshot: item.collectionNameSnapshot,
      productUuidSnapshot: item.productUuidSnapshot,
      productIdSnapshot: item.productIdSnapshot,
      productNameSnapshot: item.productNameSnapshot,
      colorSnapshot: item.colorSnapshot,
      size: item.size,
      printedName: item.printedName,
      printedNumber: item.printedNumber,
      quantity: 1,
      basePriceThb: priced.basePriceThb,
      sizeSurchargeThb: priced.sizeSurchargeThb,
      unitPriceThb: priced.unitPriceThb,
      lineTotalThb: priced.lineTotalThb
    };
  });

  const requestFingerprint = computeOrderRequestFingerprint({
    universityId: university.id,
    fullName,
    phone,
    instagram,
    deliveryMethod,
    shippingAddress,
    pickupPointId: pickupPointIdSnapshot,
    transferAt: parsedTransfer.iso,
    items: items.map((item) => ({
      productUuid: item.productUuidSnapshot,
      size: item.size,
      printedName: item.printedName,
      printedNumber: item.printedNumber
    }))
  });

  // Detect stale customer quote before upload/commit so staff & customer
  // never silently disagree on transferred payment amounts. If an identical
  // submission already committed before the price changed, allow clean replay.
  if (
    draft.reviewedTotalThb !== undefined &&
    draft.reviewedTotalThb !== pricing.totalThb
  ) {
    if (existingSubmission) {
      if (existingSubmission.requestFingerprint !== requestFingerprint) {
        throw new ConflictError(
          "รหัสการส่งคำสั่งซื้อนี้ถูกใช้งานแล้ว กรุณาตรวจสอบรายการและส่งใหม่อีกครั้ง"
        );
      }
      // Identical retry of an already-committed order — let persistOrderWithPaymentSlip replay it.
    } else {
      throw new QuoteChangedError(
        "ราคาหรือเงื่อนไขการจัดส่งมีการเปลี่ยนแปลง กรุณาตรวจสอบยอดชำระล่าสุดก่อนยืนยันคำสั่งซื้อ",
        {
          itemCount: pricing.itemCount,
          merchandiseSubtotalThb: pricing.merchandiseSubtotalThb,
          discountThb: pricing.discountThb,
          netMerchandiseThb: pricing.netMerchandiseThb,
          shippingFeeThb: pricing.shippingFeeThb,
          totalThb: pricing.totalThb
        }
      );
    }
  }

  const snapshot: ValidatedOrderSnapshot = {
    orderId,
    submissionKey,
    requestFingerprint,
    expectedSettingsVersion: settings.settingsVersion,
    createdAt: now.toISOString(),
    fullName,
    phone,
    instagram,
    universityIdSnapshot: university.id,
    universitySlugSnapshot: university.slug,
    universityNameThSnapshot: university.nameTh,
    universityNameEnSnapshot: university.nameEn,
    deliveryMethod,
    shippingAddress,
    pickupPointIdSnapshot,
    pickupPointLabelSnapshot,
    pickupPointLocationSnapshot,
    itemCount: pricing.itemCount,
    merchandiseSubtotalThb: pricing.merchandiseSubtotalThb,
    discountThb: pricing.discountThb,
    netMerchandiseThb: pricing.netMerchandiseThb,
    shippingFeeThb: pricing.shippingFeeThb,
    totalThb: pricing.totalThb,
    shippingFirstRateSnapshotThb:
      deliveryMethod === "shipping" ? settings.shippingRates.firstItemThb : 0,
    shippingAdditionalRateSnapshotThb:
      deliveryMethod === "shipping"
        ? settings.shippingRates.additionalItemThb
        : 0,
    quantityDiscountApplied: pricing.quantityDiscountApplied,
    quantityDiscountMinQtySnapshot: pricing.quantityDiscountApplied
      ? settings.quantityDiscount.minQuantity
      : null,
    quantityDiscountAmountSnapshotThb: pricing.quantityDiscountApplied
      ? settings.quantityDiscount.fixedDiscountThb
      : null,
    transferAt: parsedTransfer.iso,
    items
  };

  return {
    snapshot,
    existingSubmission
  };
}

export async function prepareAuthoritativeOrderSnapshot(
  draft: OrderSubmissionDraft,
  now = new Date()
): Promise<ValidatedOrderSnapshot> {
  const prepared = await prepareAuthoritativeOrderSubmission(draft, now);
  return prepared.snapshot;
}

export type PersistOrderTimings = {
  blobUploadMs: number;
  rpcCommitMs: number;
};

/**
 * Coordinates durable idempotency check, private Blob payment-slip upload,
 * atomic PostgreSQL persistence, and safe compensating cleanup.
 *
 * Compensation guarantees (ARCHITECTURE.md Section 4):
 * - Checks existing submission before uploading to avoid orphan slips on retries.
 * - On concurrent duplicate replay, deletes only the newly uploaded losing slip.
 * - On uncertain DB failure, re-checks `submission_key` before cleanup so a
 *   committed order's evidence is NEVER deleted.
 */
export async function persistOrderWithPaymentSlip(params: {
  snapshot: ValidatedOrderSnapshot;
  slip: Omit<PaymentSlipUploadInput, "orderId">;
  slipStorage?: PrivatePaymentSlipStorage;
  /** Optional pre-fetched idempotency result from Wave 1 to avoid a redundant DB RTT. */
  preloadedExistingSubmission?: ExistingSubmissionLookup | null;
  onTimings?: (timings: PersistOrderTimings) => void;
}): Promise<OrderPersistenceConfirmation> {
  const slipStorage =
    params.slipStorage ?? new VercelBlobPaymentSlipStorage();

  // Fast-path idempotency check prior to uploading a new Blob object.
  const existingBeforeUpload =
    params.preloadedExistingSubmission !== undefined
      ? params.preloadedExistingSubmission
      : await findOrderBySubmissionKey(params.snapshot.submissionKey);

  if (existingBeforeUpload) {
    if (
      existingBeforeUpload.requestFingerprint ===
      params.snapshot.requestFingerprint
    ) {
      params.onTimings?.({ blobUploadMs: 0, rpcCommitMs: 0 });
      return existingBeforeUpload.confirmation;
    }
    throw new ConflictError(
      "รหัสการส่งคำสั่งซื้อนี้ถูกใช้งานแล้ว กรุณาตรวจสอบรายการและส่งใหม่อีกครั้ง"
    );
  }

  const blobStartedAt = Date.now();
  const uploaded = await slipStorage.upload({
    orderId: params.snapshot.orderId,
    buffer: params.slip.buffer,
    mimeType: params.slip.mimeType,
    extension: params.slip.extension
  });
  const blobUploadMs = Date.now() - blobStartedAt;

  const rpcStartedAt = Date.now();
  try {
    const confirmation = await createOrderWithItemsAtomic(
      params.snapshot,
      uploaded.fileId
    );
    const rpcCommitMs = Date.now() - rpcStartedAt;
    params.onTimings?.({ blobUploadMs, rpcCommitMs });

    // A concurrent request won the submission_key lock and committed first:
    // clean up this losing attempt's newly uploaded slip on a best-effort basis.
    if (confirmation.outcome === "replayed") {
      await cleanupSlipBestEffort(slipStorage, uploaded.fileId, "duplicate-replay");
    }

    return confirmation;
  } catch (error) {
    const rpcCommitMs = Date.now() - rpcStartedAt;
    params.onTimings?.({ blobUploadMs, rpcCommitMs });
    // Re-check whether the RPC actually committed despite a transient error
    // before attempting to delete the uploaded slip.
    let committedOnRetryCheck: Awaited<
      ReturnType<typeof findOrderBySubmissionKey>
    > = null;
    try {
      committedOnRetryCheck = await findOrderBySubmissionKey(
        params.snapshot.submissionKey
      );
    } catch {
      // Outcome remains uncertain: DO NOT delete potentially referenced evidence.
      console.warn("Skipping slip cleanup because order commit status is uncertain", {
        operation: "persist-order-with-slip"
      });
      throw error;
    }

    if (
      committedOnRetryCheck &&
      committedOnRetryCheck.confirmation.orderId === params.snapshot.orderId
    ) {
      // Our own order actually committed; return the confirmed result.
      return committedOnRetryCheck.confirmation;
    }

    // Confirmed not committed under this order's slip: safe to clean up.
    await cleanupSlipBestEffort(slipStorage, uploaded.fileId, "db-rollback");
    throw error;
  }
}

export type DeleteOrderWithCleanupResult = DeleteOrderAtomicResult & {
  slipCleanupStatus: "deleted" | "skipped" | "failed";
};

/**
 * Permanently deletes an order and its cascaded items atomically first, then
 * performs best-effort cleanup of the private payment slip in Vercel Blob.
 */
export async function deleteOrderWithSlipCleanup(
  orderId: string,
  slipStorage: PrivatePaymentSlipStorage = new VercelBlobPaymentSlipStorage()
): Promise<DeleteOrderWithCleanupResult | null> {
  const deleted = await deleteOrderByOrderIdAtomic(orderId);
  if (!deleted) {
    return null;
  }

  if (
    !deleted.deletedSlipFileId ||
    !isBlobSlipReference(deleted.deletedSlipFileId)
  ) {
    return { ...deleted, slipCleanupStatus: "skipped" };
  }

  try {
    await slipStorage.delete(deleted.deletedSlipFileId);
    return { ...deleted, slipCleanupStatus: "deleted" };
  } catch {
    console.warn("Post-commit private slip cleanup failed", {
      operation: "delete-order-with-slip-cleanup"
    });
    return { ...deleted, slipCleanupStatus: "failed" };
  }
}

async function cleanupSlipBestEffort(
  slipStorage: PrivatePaymentSlipStorage,
  fileId: string,
  reason: "duplicate-replay" | "db-rollback"
): Promise<void> {
  try {
    await slipStorage.delete(fileId);
  } catch {
    console.warn("Best-effort orphan slip cleanup failed", {
      operation: "persist-order-with-slip",
      reason
    });
  }
}
