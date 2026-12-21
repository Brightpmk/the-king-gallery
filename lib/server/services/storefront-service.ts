import "server-only";

import { unstable_cache } from "next/cache";
import { cache } from "react";
import {
  isCollectionVisibleOnStorefront,
  isProductPurchasable,
  isValidProductId,
  isValidSlug,
  resolveSizeSurchargeMap,
  type Collection,
  type Product,
  type SizeSurchargeMap,
  type University
} from "@/lib/domain/catalog";
import { SERVER_MAX_JERSEYS_PER_ORDER_CEILING } from "@/lib/domain/customization";
import { CATALOG_CACHE_TAGS } from "@/lib/server/cache/catalog-cache";
import {
  getCollectionBySlug,
  getCollectionsByIds,
  getProductByPublicId,
  getProductsByPublicIds,
  getSizeSurchargesByCollectionIds,
  getStoreSettings,
  getUniversityById,
  getUniversityBySlug,
  listCollectionsBySlug,
  listCollectionsByUniversity,
  listCollectionsByUniversityIds,
  listPickupPointsByUniversity,
  listProductImagesByProductUuids,
  listProductsByCollection,
  listProductsByCollectionIds,
  listUniversities
} from "@/lib/server/supabase/catalog-repository";
import type {
  StoreCartProductStatus,
  StoreCollectionDetail,
  StoreCollectionSummary,
  StoreCollectionView,
  StoreHomeCatalogView,
  StoreHomeCollectionGroup,
  StoreHomeView,
  StoreNavigationData,
  StoreOrderRules,
  StorePaymentInfo,
  StorePickupPoint,
  StoreProductColorway,
  StoreProductSummary,
  StoreProductUniversityEdition,
  StoreProductView,
  StoreUniversity,
  StoreUniversityView
} from "@/lib/storefront/types";

/**
 * Public storefront read models.
 *
 * Every loader is wrapped in `unstable_cache` tagged with the shared catalog
 * tags invalidated by admin mutations (`catalog`, plus scoped tags), with a
 * bounded time-based safety net. React `cache` deduplicates calls between
 * `generateMetadata` and the page within one render.
 */

const STORE_REVALIDATE_SECONDS = 300;
export const MAX_CART_VALIDATION_PRODUCTS = 100;

function toStoreUniversity(university: University): StoreUniversity {
  return {
    id: university.id,
    slug: university.slug,
    nameTh: university.nameTh,
    nameEn: university.nameEn,
    logoUrl: university.logoUrl,
    coverImageUrl: university.coverImageUrl
  };
}

function toCollectionSummary(
  university: University,
  collection: Collection
): StoreCollectionSummary {
  return {
    id: collection.id,
    slug: collection.slug,
    name: collection.name,
    description: collection.description,
    coverImageUrl: collection.coverImageUrl,
    coverImageAspectRatio: collection.coverImageAspectRatio,
    coverImageFit: collection.coverImageFit,
    productImageAspectRatio: collection.productImageAspectRatio,
    productImageFit: collection.productImageFit,
    purchasable: university.active && collection.active
  };
}

function toCollectionDetail(
  university: University,
  collection: Collection
): StoreCollectionDetail {
  return {
    ...toCollectionSummary(university, collection),
    sizeChartImageUrl: collection.sizeChartImageUrl,
    sizeGuide: collection.sizeGuide
  };
}

function toProductSummary(
  product: Product,
  surcharges: SizeSurchargeMap
): StoreProductSummary {
  const sizeFees = product.availableSizes.map((size) => surcharges[size] ?? 0);
  const minFee = sizeFees.length > 0 ? Math.min(...sizeFees) : 0;
  return {
    productId: product.productId,
    name: product.name,
    color: product.color,
    basePriceThb: product.basePriceThb,
    fromPriceThb: product.basePriceThb + minFee,
    hasSizeSurcharge: sizeFees.some((fee) => fee > 0),
    coverImageUrl: product.coverImageUrl,
    availableSizes: product.availableSizes
  };
}

function normalizeMatchTokens(value: string): Set<string> {
  const cleaned = value
    .toLowerCase()
    .replace(/jers[ae]?y/g, " ")
    .replace(/[^a-z0-9\u0e00-\u0e7f]+/g, " ")
    .trim();
  return new Set(cleaned.split(/\s+/).filter(Boolean));
}

function findBestMatchingProduct(
  source: Product,
  candidates: readonly Product[]
): Product | null {
  if (candidates.length === 0) return null;

  const sourceColorTokens = normalizeMatchTokens(source.color);
  const sourceNameTokens = normalizeMatchTokens(source.name);

  let best: Product | null = null;
  let bestScore = -1;

  for (const candidate of candidates) {
    let score = 0;
    const candColorTokens = normalizeMatchTokens(candidate.color);
    const candNameTokens = normalizeMatchTokens(candidate.name);

    // Exact normalized name or color match carries highest signal.
    if (
      source.name.trim().toLowerCase() === candidate.name.trim().toLowerCase()
    ) {
      score += 12;
    }
    if (
      source.color.trim().toLowerCase() ===
      candidate.color.trim().toLowerCase()
    ) {
      score += 8;
    }

    // Token overlap across both name and color handles typos like JERSY/JERSEY
    // or copy-pasted color fields cleanly.
    for (const token of sourceNameTokens) {
      if (candNameTokens.has(token)) score += 4;
      if (candColorTokens.has(token)) score += 3;
    }
    for (const token of sourceColorTokens) {
      if (candColorTokens.has(token)) score += 3;
      if (candNameTokens.has(token)) score += 2;
    }

    if (candidate.sortOrder === source.sortOrder) {
      score += 1;
    }

    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best ?? candidates[0] ?? null;
}

// ── Shared Storefront Navigation ────────────────────────────────────────────

const loadStoreNavigationData = unstable_cache(
  async (): Promise<StoreNavigationData> => {
    const universities = await listUniversities({ activeOnly: true });
    if (universities.length === 0) {
      return { universities: [] };
    }

    const allCollections = await listCollectionsByUniversityIds(
      universities.map((u) => u.id)
    );
    const colsByUni = new Map<string, Collection[]>();
    for (const col of allCollections) {
      const list = colsByUni.get(col.universityId) ?? [];
      list.push(col);
      colsByUni.set(col.universityId, list);
    }

    return {
      universities: universities.map((uni) => {
        const visible = (colsByUni.get(uni.id) ?? []).filter((col) =>
          isCollectionVisibleOnStorefront(uni, col)
        );
        return {
          id: uni.id,
          slug: uni.slug,
          nameTh: uni.nameTh,
          nameEn: uni.nameEn,
          collections: visible.map((col) => ({
            slug: col.slug,
            name: col.name,
            purchasable: uni.active && col.active
          }))
        };
      })
    };
  },
  ["store-navigation-v1"],
  {
    tags: [CATALOG_CACHE_TAGS.all, CATALOG_CACHE_TAGS.universities],
    revalidate: STORE_REVALIDATE_SECONDS
  }
);

export const getStoreNavigationData = cache(() => loadStoreNavigationData());

// ── Homepage (legacy lightweight + full collection-grouped catalog) ─────────

const loadStoreHome = unstable_cache(
  async (): Promise<StoreHomeView> => {
    const universities = await listUniversities({ activeOnly: true });
    return { universities: universities.map(toStoreUniversity) };
  },
  ["store-home-v1"],
  {
    tags: [CATALOG_CACHE_TAGS.all, CATALOG_CACHE_TAGS.universities],
    revalidate: STORE_REVALIDATE_SECONDS
  }
);

export const getStoreHome = cache(() => loadStoreHome());

const loadStoreHomeCatalog = unstable_cache(
  async (): Promise<StoreHomeCatalogView> => {
    const [universities, settings] = await Promise.all([
      listUniversities({ activeOnly: true }),
      getStoreSettings()
    ]);

    const rules: StoreOrderRules = {
      maxOrderQuantity: settings.maxOrderQuantity,
      serverMaxJerseys: SERVER_MAX_JERSEYS_PER_ORDER_CEILING,
      shippingRates: settings.shippingRates,
      quantityDiscount: settings.quantityDiscount
    };

    if (universities.length === 0) {
      return { universities: [], rules };
    }

    const uniById = new Map(universities.map((u) => [u.id, u]));
    const allCollections = await listCollectionsByUniversityIds(
      universities.map((u) => u.id)
    );
    const visibleCollections = allCollections.filter((col) => {
      const uni = uniById.get(col.universityId);
      return uni ? isCollectionVisibleOnStorefront(uni, col) : false;
    });

    const visibleCollectionIds = visibleCollections.map((c) => c.id);
    const [allProducts, surchargeMap] = await Promise.all([
      listProductsByCollectionIds(visibleCollectionIds, { activeOnly: true }),
      getSizeSurchargesByCollectionIds(visibleCollectionIds)
    ]);

    const productsByCollection = new Map<string, Product[]>();
    for (const prod of allProducts) {
      const list = productsByCollection.get(prod.collectionId) ?? [];
      list.push(prod);
      productsByCollection.set(prod.collectionId, list);
    }

    const collectionsByUni = new Map<string, StoreHomeCollectionGroup[]>();
    for (const col of visibleCollections) {
      const uni = uniById.get(col.universityId);
      if (!uni) continue;
      const surcharges =
        surchargeMap.get(col.id) ?? resolveSizeSurchargeMap(null);
      const colProducts = (productsByCollection.get(col.id) ?? []).map((p) =>
        toProductSummary(p, surcharges)
      );
      const group: StoreHomeCollectionGroup = {
        ...toCollectionDetail(uni, col),
        sizeSurcharges: surcharges,
        products: colProducts
      };
      const list = collectionsByUni.get(uni.id) ?? [];
      list.push(group);
      collectionsByUni.set(uni.id, list);
    }

    return {
      universities: universities.map((uni) => ({
        university: toStoreUniversity(uni),
        homepageCampaign: uni.homepageCampaign,
        collections: collectionsByUni.get(uni.id) ?? []
      })),
      rules
    };
  },
  ["store-home-catalog-v3"],
  {
    tags: [
      CATALOG_CACHE_TAGS.all,
      CATALOG_CACHE_TAGS.universities,
      CATALOG_CACHE_TAGS.settings
    ],
    revalidate: STORE_REVALIDATE_SECONDS
  }
);

export const getStoreHomeCatalog = cache(() => loadStoreHomeCatalog());

// ── University (collection-grouped lookbook & catalog) ──────────────────────

export const getStoreUniversity = cache(
  async (universitySlug: string): Promise<StoreUniversityView | null> => {
    if (!isValidSlug(universitySlug)) {
      return null;
    }

    return unstable_cache(
      async (): Promise<StoreUniversityView | null> => {
        const [university, allActiveUniversities, settings] = await Promise.all(
          [
            getUniversityBySlug(universitySlug),
            listUniversities({ activeOnly: true }),
            getStoreSettings()
          ]
        );
        if (!university || !university.active) {
          return null;
        }

        const collections = await listCollectionsByUniversity(university.id);
        const visible = collections.filter((c) =>
          isCollectionVisibleOnStorefront(university, c)
        );
        const visibleIds = visible.map((c) => c.id);
        const [products, surchargeMap] = await Promise.all([
          listProductsByCollectionIds(visibleIds, { activeOnly: true }),
          getSizeSurchargesByCollectionIds(visibleIds)
        ]);

        const productsByCol = new Map<string, Product[]>();
        for (const prod of products) {
          const list = productsByCol.get(prod.collectionId) ?? [];
          list.push(prod);
          productsByCol.set(prod.collectionId, list);
        }

        return {
          university: toStoreUniversity(university),
          allUniversities: allActiveUniversities.map(toStoreUniversity),
          collections: visible.map((col) => {
            const surcharges =
              surchargeMap.get(col.id) ?? resolveSizeSurchargeMap(null);
            return {
              ...toCollectionDetail(university, col),
              sizeSurcharges: surcharges,
              products: (productsByCol.get(col.id) ?? []).map((p) =>
                toProductSummary(p, surcharges)
              )
            };
          }),
          rules: {
            maxOrderQuantity: settings.maxOrderQuantity,
            serverMaxJerseys: SERVER_MAX_JERSEYS_PER_ORDER_CEILING,
            shippingRates: settings.shippingRates,
            quantityDiscount: settings.quantityDiscount
          }
        };
      },
      ["store-university-v3", universitySlug],
      {
        tags: [
          CATALOG_CACHE_TAGS.all,
          CATALOG_CACHE_TAGS.university(universitySlug),
          CATALOG_CACHE_TAGS.settings
        ],
        revalidate: STORE_REVALIDATE_SECONDS
      }
    )();
  }
);

// ── Collection shop ─────────────────────────────────────────────────────────

export const getStoreCollection = cache(
  async (
    universitySlug: string,
    collectionSlug: string
  ): Promise<StoreCollectionView | null> => {
    if (!isValidSlug(universitySlug) || !isValidSlug(collectionSlug)) {
      return null;
    }

    return unstable_cache(
      async (): Promise<StoreCollectionView | null> => {
        const [university, allActiveUniversities] = await Promise.all([
          getUniversityBySlug(universitySlug),
          listUniversities({ activeOnly: true })
        ]);
        if (!university || !university.active) {
          return null;
        }

        const [collection, allCollections] = await Promise.all([
          getCollectionBySlug(university.id, collectionSlug),
          listCollectionsByUniversity(university.id)
        ]);
        if (
          !collection ||
          !isCollectionVisibleOnStorefront(university, collection)
        ) {
          return null;
        }

        const [products, surchargeMap] = await Promise.all([
          listProductsByCollection(collection.id, { activeOnly: true }),
          getSizeSurchargesByCollectionIds([collection.id])
        ]);
        const sizeSurcharges =
          surchargeMap.get(collection.id) ?? resolveSizeSurchargeMap(null);

        return {
          university: toStoreUniversity(university),
          allUniversities: allActiveUniversities.map(toStoreUniversity),
          collection: toCollectionDetail(university, collection),
          siblings: allCollections
            .filter((c) => isCollectionVisibleOnStorefront(university, c))
            .map((c) => ({
              slug: c.slug,
              name: c.name,
              purchasable: university.active && c.active
            })),
          sizeSurcharges,
          products: products.map((p) => toProductSummary(p, sizeSurcharges))
        };
      },
      ["store-collection-v3", universitySlug, collectionSlug],
      {
        tags: [
          CATALOG_CACHE_TAGS.all,
          CATALOG_CACHE_TAGS.university(universitySlug),
          CATALOG_CACHE_TAGS.collection(universitySlug, collectionSlug)
        ],
        revalidate: STORE_REVALIDATE_SECONDS
      }
    )();
  }
);

// ── Product detail (with sibling colorways + cross-university editions) ─────

export const getStoreProduct = cache(
  async (productId: string): Promise<StoreProductView | null> => {
    if (!isValidProductId(productId)) {
      return null;
    }

    return unstable_cache(
      async (): Promise<StoreProductView | null> => {
        const product = await getProductByPublicId(productId);
        if (!product || !product.active) {
          return null;
        }

        const collection = (
          await getCollectionsByIds([product.collectionId])
        ).get(product.collectionId);
        if (!collection) {
          return null;
        }

        const university = await getUniversityById(collection.universityId);
        if (
          !university ||
          !university.active ||
          !isCollectionVisibleOnStorefront(university, collection)
        ) {
          return null;
        }

        const [
          surchargeMap,
          siblingProducts,
          sameSlugCollections,
          allActiveUniversities,
          universityCollections,
          pickupPointRows
        ] = await Promise.all([
          getSizeSurchargesByCollectionIds([collection.id]),
          listProductsByCollection(collection.id, { activeOnly: true }),
          listCollectionsBySlug(collection.slug),
          listUniversities({ activeOnly: true }),
          listCollectionsByUniversity(university.id),
          listPickupPointsByUniversity(university.id, { activeOnly: true })
        ]);

        // Load full gallery URLs for every sibling colorway in one batch query.
        const siblingImagesMap = await listProductImagesByProductUuids(
          siblingProducts.map((p) => p.id)
        );

        const colorways: StoreProductColorway[] = siblingProducts.map((sib) => {
          const galleryUrls = (siblingImagesMap.get(sib.id) ?? []).map(
            (img) => img.imageUrl
          );
          const resolvedImages =
            galleryUrls.length > 0
              ? galleryUrls
              : sib.coverImageUrl
                ? [sib.coverImageUrl]
                : [];
          return {
            productId: sib.productId,
            name: sib.name,
            color: sib.color,
            description: sib.description,
            basePriceThb: sib.basePriceThb,
            availableSizes: sib.availableSizes,
            images: resolvedImages,
            coverImageUrl: sib.coverImageUrl ?? resolvedImages[0] ?? null
          };
        });

        // Resolve cross-university editions carrying this collection slug.
        const activeUniById = new Map(
          allActiveUniversities.map((u) => [u.id, u])
        );
        const visibleCounterpartCollections = sameSlugCollections.filter(
          (col) => {
            const uni = activeUniById.get(col.universityId);
            return uni ? isCollectionVisibleOnStorefront(uni, col) : false;
          }
        );

        const counterpartProducts = await listProductsByCollectionIds(
          visibleCounterpartCollections.map((c) => c.id),
          { activeOnly: true }
        );
        const productsByCounterpartCol = new Map<string, Product[]>();
        for (const p of counterpartProducts) {
          const list = productsByCounterpartCol.get(p.collectionId) ?? [];
          list.push(p);
          productsByCounterpartCol.set(p.collectionId, list);
        }

        const counterpartColByUniId = new Map(
          visibleCounterpartCollections.map((c) => [c.universityId, c])
        );

        const universityEditions: StoreProductUniversityEdition[] = [];
        for (const activeUni of allActiveUniversities) {
          const counterpartCol = counterpartColByUniId.get(activeUni.id);
          if (!counterpartCol) continue;

          if (activeUni.id === university.id) {
            universityEditions.push({
              university: toStoreUniversity(activeUni),
              collectionSlug: counterpartCol.slug,
              collectionName: counterpartCol.name,
              purchasable: activeUni.active && counterpartCol.active,
              targetProductId: product.productId,
              isCurrent: true
            });
            continue;
          }

          const candidates =
            productsByCounterpartCol.get(counterpartCol.id) ?? [];
          const match = findBestMatchingProduct(product, candidates);
          if (!match) continue;

          universityEditions.push({
            university: toStoreUniversity(activeUni),
            collectionSlug: counterpartCol.slug,
            collectionName: counterpartCol.name,
            purchasable: activeUni.active && counterpartCol.active,
            targetProductId: match.productId,
            isCurrent: false
          });
        }

        const galleryUrls = product.images.map((image) => image.imageUrl);
        const images =
          galleryUrls.length > 0
            ? galleryUrls
            : product.coverImageUrl
              ? [product.coverImageUrl]
              : [];

        const otherCollections = universityCollections
          .filter(
            (c) =>
              c.id !== collection.id &&
              isCollectionVisibleOnStorefront(university, c)
          )
          .map((c) => ({
            slug: c.slug,
            name: c.name,
            coverImageUrl: c.coverImageUrl,
            purchasable: university.active && c.active
          }));

        return {
          university: toStoreUniversity(university),
          collection: toCollectionDetail(university, collection),
          product: {
            productId: product.productId,
            name: product.name,
            color: product.color,
            description: product.description,
            basePriceThb: product.basePriceThb,
            availableSizes: product.availableSizes,
            images
          },
          colorways,
          universityEditions,
          otherCollections,
          pickupPoints: pickupPointRows.map((pt) => ({
            id: pt.id,
            label: pt.label,
            locationInstructions: pt.locationInstructions
          })),
          sizeSurcharges:
            surchargeMap.get(collection.id) ?? resolveSizeSurchargeMap(null),
          purchasable: isProductPurchasable(university, collection, product)
        };
      },
      ["store-product-v3", productId],
      {
        tags: [CATALOG_CACHE_TAGS.all, CATALOG_CACHE_TAGS.product(productId)],
        revalidate: STORE_REVALIDATE_SECONDS
      }
    )();
  }
);

// ── Public order rules (display only; server re-checks at submission) ───────

const loadStoreOrderRules = unstable_cache(
  async (): Promise<StoreOrderRules> => {
    const settings = await getStoreSettings();
    return {
      maxOrderQuantity: settings.maxOrderQuantity,
      serverMaxJerseys: SERVER_MAX_JERSEYS_PER_ORDER_CEILING,
      shippingRates: settings.shippingRates,
      quantityDiscount: settings.quantityDiscount
    };
  },
  ["store-order-rules-v1"],
  {
    tags: [CATALOG_CACHE_TAGS.all, CATALOG_CACHE_TAGS.settings],
    revalidate: STORE_REVALIDATE_SECONDS
  }
);

export const getStoreOrderRules = cache(() => loadStoreOrderRules());

/**
 * Uncached live checkout context (rules, merchant payment QR/payee, and active
 * university-scoped pickup points) used during checkout so customers always see
 * authoritative settings before transfer and review.
 */
export async function getLiveStoreCheckoutContext(
  universitySlug?: string | null
): Promise<{
  rules: StoreOrderRules;
  payment: StorePaymentInfo;
  pickupPoints: StorePickupPoint[];
}> {
  const settings = await getStoreSettings();
  const rules: StoreOrderRules = {
    maxOrderQuantity: settings.maxOrderQuantity,
    serverMaxJerseys: SERVER_MAX_JERSEYS_PER_ORDER_CEILING,
    shippingRates: settings.shippingRates,
    quantityDiscount: settings.quantityDiscount
  };
  const payment: StorePaymentInfo = {
    qrImageUrl: settings.paymentQrImageUrl,
    payeeName: settings.paymentPayeeName,
    accountLabel: settings.paymentAccountLabel,
    instructions: settings.paymentInstructions
  };

  let pickupPoints: StorePickupPoint[] = [];
  const trimmedSlug = universitySlug?.trim() ?? "";
  if (trimmedSlug && isValidSlug(trimmedSlug)) {
    const university = await getUniversityBySlug(trimmedSlug);
    if (university && university.active) {
      const rows = await listPickupPointsByUniversity(university.id, {
        activeOnly: true
      });
      pickupPoints = rows.map((point) => ({
        id: point.id,
        label: point.label,
        locationInstructions: point.locationInstructions
      }));
    }
  }

  return { rules, payment, pickupPoints };
}

// ── Stale cart reconciliation (uncached, authoritative live reads) ──────────

/**
 * Resolves the current public status of products referenced by a device-local
 * cart. Products whose own record or ancestors are inactive or hidden resolve
 * as `unavailable`; visible-but-closed collections resolve as `closed`.
 * Display-only: order submission must independently re-validate everything.
 */
export async function resolveCartProductStatuses(
  rawProductIds: readonly string[]
): Promise<Record<string, StoreCartProductStatus>> {
  const productIds = Array.from(
    new Set(rawProductIds.filter((id) => isValidProductId(id)))
  ).slice(0, MAX_CART_VALIDATION_PRODUCTS);

  const result: Record<string, StoreCartProductStatus> = {};
  for (const id of productIds) {
    result[id] = { status: "unavailable", productId: id };
  }
  if (productIds.length === 0) {
    return result;
  }

  const products = await getProductsByPublicIds(productIds);
  const activeProducts = Array.from(products.values()).filter((p) => p.active);
  const collectionIds = activeProducts.map((p) => p.collectionId);

  const [collections, surchargeMap, universities] = await Promise.all([
    getCollectionsByIds(collectionIds),
    getSizeSurchargesByCollectionIds(collectionIds),
    listUniversities()
  ]);
  const universityById = new Map(universities.map((u) => [u.id, u]));

  for (const product of activeProducts) {
    const collection = collections.get(product.collectionId);
    const university = collection
      ? universityById.get(collection.universityId)
      : undefined;
    if (
      !collection ||
      !university ||
      !university.active ||
      !isCollectionVisibleOnStorefront(university, collection)
    ) {
      continue;
    }

    result[product.productId] = {
      status: isProductPurchasable(university, collection, product)
        ? "available"
        : "closed",
      productId: product.productId,
      name: product.name,
      color: product.color,
      basePriceThb: product.basePriceThb,
      availableSizes: product.availableSizes,
      sizeSurcharges:
        surchargeMap.get(collection.id) ?? resolveSizeSurchargeMap(null),
      coverImageUrl: product.coverImageUrl,
      collection: {
        id: collection.id,
        slug: collection.slug,
        name: collection.name
      },
      university: {
        id: university.id,
        slug: university.slug,
        nameEn: university.nameEn,
        nameTh: university.nameTh
      }
    };
  }

  return result;
}
