import "server-only";

import type {
  SalesCollectionRow,
  SalesPaymentScope,
  SalesProductRow,
  SalesStatusOverview,
  SalesSummaryFilters,
  SalesSummaryResponse,
  SalesUniversityRow
} from "@/lib/admin/sales";
import {
  FULFILLMENT_STATUSES,
  PAYMENT_STATUSES,
  type FulfillmentStatus,
  type PaymentStatus
} from "@/lib/domain/orders";
import { JERSEY_SIZES, isJerseySize, type JerseySize } from "@/lib/domain/sizes";
import { DatabaseError, extractSafeDatabaseDiagnostics } from "@/lib/server/errors";
import {
  getTodayBangkokFilenameDate,
  sanitizeSpreadsheetText,
  styleAdminWorksheet
} from "@/lib/server/excel/spreadsheet-safety";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";
import { bangkokDateRangeToUtcBounds } from "@/lib/server/supabase/order-admin-repository";

type SalesOrderRow = {
  id: string;
  order_id: string;
  created_at: string;
  university_id_snapshot: string;
  university_name_en_snapshot: string;
  university_name_th_snapshot: string;
  item_count: number;
  merchandise_subtotal_thb: number;
  discount_thb: number;
  net_merchandise_thb: number;
  shipping_fee_thb: number;
  total_thb: number;
  payment_status: PaymentStatus;
  fulfillment_status: FulfillmentStatus;
};

type SalesItemRow = {
  order_uuid: string;
  university_id_snapshot: string;
  university_name_en_snapshot: string;
  university_name_th_snapshot: string;
  collection_id_snapshot: string;
  collection_name_snapshot: string;
  product_id_snapshot: string;
  product_name_snapshot: string;
  color_snapshot: string;
  size: string;
  line_total_thb: number;
};

const CHUNK_SIZE = 1000;
const MAX_REPORT_ROWS = 50_000;

function createZeroSizeCounts(): Record<JerseySize, number> {
  return Object.fromEntries(JERSEY_SIZES.map((s) => [s, 0])) as Record<
    JerseySize,
    number
  >;
}

export function parseSalesQueryParams(url: URL): SalesSummaryFilters {
  const paymentRaw = url.searchParams.get("paymentScope");
  const paymentScope: SalesPaymentScope =
    paymentRaw === "verified_and_pending" || paymentRaw === "all"
      ? paymentRaw
      : "verified_only";

  const sizeRaw = url.searchParams.get("size");
  const includeCancelled = url.searchParams.get("includeCancelled") === "true";

  return {
    universityId: url.searchParams.get("universityId") ?? undefined,
    collectionId: url.searchParams.get("collectionId") ?? undefined,
    productId: url.searchParams.get("productId") ?? undefined,
    size: sizeRaw && isJerseySize(sizeRaw) ? sizeRaw : "all",
    paymentScope,
    includeCancelled,
    dateFrom: url.searchParams.get("dateFrom") ?? undefined,
    dateTo: url.searchParams.get("dateTo") ?? undefined
  };
}

async function fetchScopedOrders(
  filters: SalesSummaryFilters
): Promise<SalesOrderRow[]> {
  const client = getSupabaseServiceClient();
  const { fromIso, toExclusiveIso } = bangkokDateRangeToUtcBounds(
    filters.dateFrom,
    filters.dateTo
  );

  const rows: SalesOrderRow[] = [];
  let offset = 0;

  while (offset < MAX_REPORT_ROWS) {
    let query = client
      .from("orders")
      .select(
        [
          "id",
          "order_id",
          "created_at",
          "university_id_snapshot",
          "university_name_en_snapshot",
          "university_name_th_snapshot",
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
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });

    if (filters.universityId && filters.universityId !== "all") {
      query = query.eq("university_id_snapshot", filters.universityId);
    }
    if (fromIso) {
      query = query.gte("created_at", fromIso);
    }
    if (toExclusiveIso) {
      query = query.lt("created_at", toExclusiveIso);
    }

    const { data, error } = await query.range(offset, offset + CHUNK_SIZE - 1);
    if (error) {
      console.error(
        "Sales orders query failed",
        extractSafeDatabaseDiagnostics(error, "sales-orders")
      );
      throw new DatabaseError("Unable to load sales orders.", error);
    }

    const batch = (data ?? []) as unknown as SalesOrderRow[];
    rows.push(...batch);
    if (batch.length < CHUNK_SIZE) break;
    offset += CHUNK_SIZE;
  }

  return rows;
}

async function fetchItemsForOrders(
  orderUuids: readonly string[]
): Promise<SalesItemRow[]> {
  if (orderUuids.length === 0) return [];
  const client = getSupabaseServiceClient();
  const rows: SalesItemRow[] = [];
  const UUID_BATCH = 150;
  const CONCURRENCY = 4;
  const slices: string[][] = [];
  for (let i = 0; i < orderUuids.length; i += UUID_BATCH) {
    slices.push(orderUuids.slice(i, i + UUID_BATCH));
  }

  for (let s = 0; s < slices.length; s += CONCURRENCY) {
    if (rows.length >= MAX_REPORT_ROWS) break;
    const group = slices.slice(s, s + CONCURRENCY);
    const groupResults = await Promise.all(
      group.map(async (slice) => {
        const batchRows: SalesItemRow[] = [];
        let offset = 0;
        while (batchRows.length < MAX_REPORT_ROWS) {
          const { data, error } = await client
            .from("order_items")
            .select(
              [
                "order_uuid",
                "university_id_snapshot",
                "university_name_en_snapshot",
                "university_name_th_snapshot",
                "collection_id_snapshot",
                "collection_name_snapshot",
                "product_id_snapshot",
                "product_name_snapshot",
                "color_snapshot",
                "size",
                "line_total_thb"
              ].join(", ")
            )
            .in("order_uuid", slice)
            .range(offset, offset + CHUNK_SIZE - 1);

          if (error) {
            console.error(
              "Sales order items query failed",
              extractSafeDatabaseDiagnostics(error, "sales-items")
            );
            throw new DatabaseError("Unable to load sales items.", error);
          }

          const batch = (data ?? []) as unknown as SalesItemRow[];
          batchRows.push(...batch);
          if (batch.length < CHUNK_SIZE) break;
          offset += CHUNK_SIZE;
        }
        return batchRows;
      })
    );

    for (const part of groupResults) {
      rows.push(...part);
    }
  }

  return rows;
}

async function loadSnapshotFilterOptions() {
  const client = getSupabaseServiceClient();
  const { data } = await client
    .from("order_items")
    .select(
      [
        "university_id_snapshot",
        "university_name_en_snapshot",
        "university_name_th_snapshot",
        "collection_id_snapshot",
        "collection_name_snapshot",
        "product_id_snapshot",
        "product_name_snapshot",
        "color_snapshot"
      ].join(", ")
    )
    .limit(5000);

  const uniMap = new Map<
    string,
    { id: string; nameEn: string; nameTh: string }
  >();
  const colMap = new Map<
    string,
    { id: string; universityId: string; name: string }
  >();
  const prodMap = new Map<
    string,
    { productId: string; collectionId: string; name: string; color: string }
  >();

  for (const row of (data ?? []) as unknown as Array<{
    university_id_snapshot: string;
    university_name_en_snapshot: string;
    university_name_th_snapshot: string;
    collection_id_snapshot: string;
    collection_name_snapshot: string;
    product_id_snapshot: string;
    product_name_snapshot: string;
    color_snapshot: string;
  }>) {
    if (!uniMap.has(row.university_id_snapshot)) {
      uniMap.set(row.university_id_snapshot, {
        id: row.university_id_snapshot,
        nameEn: row.university_name_en_snapshot,
        nameTh: row.university_name_th_snapshot
      });
    }
    if (!colMap.has(row.collection_id_snapshot)) {
      colMap.set(row.collection_id_snapshot, {
        id: row.collection_id_snapshot,
        universityId: row.university_id_snapshot,
        name: row.collection_name_snapshot
      });
    }
    if (!prodMap.has(row.product_id_snapshot)) {
      prodMap.set(row.product_id_snapshot, {
        productId: row.product_id_snapshot,
        collectionId: row.collection_id_snapshot,
        name: row.product_name_snapshot,
        color: row.color_snapshot
      });
    }
  }

  return {
    universities: Array.from(uniMap.values()).sort((a, b) =>
      a.nameEn.localeCompare(b.nameEn)
    ),
    collections: Array.from(colMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
    products: Array.from(prodMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    )
  };
}

function matchesPaymentScope(
  status: PaymentStatus,
  scope: SalesPaymentScope
): boolean {
  if (scope === "verified_only") return status === "verified";
  if (scope === "verified_and_pending") {
    return (
      status === "verified" ||
      status === "pending" ||
      status === "review_required"
    );
  }
  return true;
}

/**
 * Lightweight dashboard-only order metrics query. Reads only the 6 numeric/status
 * columns from `orders` — never scanning `order_items` or dropdown filter snapshots.
 */
export async function getDashboardSalesOverview(): Promise<{
  statusOverview: SalesStatusOverview;
  verifiedShippingFeeThb: number;
}> {
  const client = getSupabaseServiceClient();
  const statusOverview: SalesStatusOverview = {
    verifiedActiveOrders: 0,
    verifiedActiveJerseys: 0,
    verifiedNetMerchandiseThb: 0,
    verifiedGrandTotalThb: 0,
    pendingReviewOrders: 0,
    pendingReviewTotalThb: 0,
    rejectedOrders: 0,
    cancelledOrders: 0
  };
  let verifiedShippingFeeThb = 0;
  let offset = 0;

  while (offset < MAX_REPORT_ROWS) {
    const { data, error } = await client
      .from("orders")
      .select(
        "item_count, net_merchandise_thb, shipping_fee_thb, total_thb, payment_status, fulfillment_status"
      )
      .range(offset, offset + CHUNK_SIZE - 1);

    if (error) {
      console.error(
        "Dashboard sales overview query failed",
        extractSafeDatabaseDiagnostics(error, "dashboard-sales-overview")
      );
      throw new DatabaseError("Unable to load dashboard sales metrics.", error);
    }

    const batch = (data ?? []) as Array<{
      item_count: number;
      net_merchandise_thb: number;
      shipping_fee_thb: number;
      total_thb: number;
      payment_status: PaymentStatus;
      fulfillment_status: FulfillmentStatus;
    }>;

    for (const order of batch) {
      if (order.fulfillment_status === "cancelled") {
        statusOverview.cancelledOrders += 1;
        continue;
      }
      if (order.payment_status === "verified") {
        statusOverview.verifiedActiveOrders += 1;
        statusOverview.verifiedActiveJerseys += order.item_count;
        statusOverview.verifiedNetMerchandiseThb += order.net_merchandise_thb;
        statusOverview.verifiedGrandTotalThb += order.total_thb;
        verifiedShippingFeeThb += order.shipping_fee_thb;
      } else if (
        order.payment_status === "pending" ||
        order.payment_status === "review_required"
      ) {
        statusOverview.pendingReviewOrders += 1;
        statusOverview.pendingReviewTotalThb += order.total_thb;
      } else if (order.payment_status === "rejected") {
        statusOverview.rejectedOrders += 1;
      }
    }

    if (batch.length < CHUNK_SIZE) break;
    offset += CHUNK_SIZE;
  }

  return { statusOverview, verifiedShippingFeeThb };
}

export async function getAdminSalesSummary(
  filters: SalesSummaryFilters = {},
  opts: { includeOptions?: boolean } = {}
): Promise<SalesSummaryResponse> {
  const paymentScope = filters.paymentScope ?? "verified_only";
  const includeCancelled = filters.includeCancelled ?? false;
  const includeOptions = opts.includeOptions ?? true;

  const [allDateUniOrders, options] = await Promise.all([
    fetchScopedOrders(filters),
    includeOptions
      ? loadSnapshotFilterOptions()
      : Promise.resolve({ universities: [], collections: [], products: [] })
  ]);

  // Always compute clear status overview across the date/university window
  // BEFORE payment/cancellation filtering so staff see verified vs pending vs cancelled clearly.
  const statusOverview: SalesStatusOverview = {
    verifiedActiveOrders: 0,
    verifiedActiveJerseys: 0,
    verifiedNetMerchandiseThb: 0,
    verifiedGrandTotalThb: 0,
    pendingReviewOrders: 0,
    pendingReviewTotalThb: 0,
    rejectedOrders: 0,
    cancelledOrders: 0
  };

  for (const order of allDateUniOrders) {
    if (order.fulfillment_status === "cancelled") {
      statusOverview.cancelledOrders += 1;
      continue;
    }
    if (order.payment_status === "verified") {
      statusOverview.verifiedActiveOrders += 1;
      statusOverview.verifiedActiveJerseys += order.item_count;
      statusOverview.verifiedNetMerchandiseThb += order.net_merchandise_thb;
      statusOverview.verifiedGrandTotalThb += order.total_thb;
    } else if (
      order.payment_status === "pending" ||
      order.payment_status === "review_required"
    ) {
      statusOverview.pendingReviewOrders += 1;
      statusOverview.pendingReviewTotalThb += order.total_thb;
    } else if (order.payment_status === "rejected") {
      statusOverview.rejectedOrders += 1;
    }
  }

  // Apply payment scope + cancelled toggle at order level.
  const scopeEligibleOrders = allDateUniOrders.filter((order) => {
    if (!includeCancelled && order.fulfillment_status === "cancelled") {
      return false;
    }
    return matchesPaymentScope(order.payment_status, paymentScope);
  });

  const allScopeItems = await fetchItemsForOrders(
    scopeEligibleOrders.map((o) => o.id)
  );

  const hasCollectionFilter = Boolean(
    filters.collectionId && filters.collectionId !== "all"
  );
  const hasProductFilter = Boolean(
    filters.productId && filters.productId !== "all"
  );
  const hasSizeFilter = Boolean(filters.size && filters.size !== "all");
  const hasItemLevelSubfilter =
    hasCollectionFilter || hasProductFilter || hasSizeFilter;

  const matchingItems = allScopeItems.filter((item) => {
    if (!isJerseySize(item.size)) return false;
    if (hasCollectionFilter && item.collection_id_snapshot !== filters.collectionId) {
      return false;
    }
    if (hasProductFilter && item.product_id_snapshot !== filters.productId) {
      return false;
    }
    if (hasSizeFilter && item.size !== filters.size) {
      return false;
    }
    return true;
  });

  const matchedOrderUuidSet = hasItemLevelSubfilter
    ? new Set(matchingItems.map((item) => item.order_uuid))
    : new Set(scopeEligibleOrders.map((o) => o.id));

  const matchedOrders = scopeEligibleOrders.filter((o) =>
    matchedOrderUuidSet.has(o.id)
  );

  // Order-level totals — each distinct matching order counted ONCE (zero double-counting).
  let orderCount = 0;
  let orderLevelJerseyCount = 0;
  let orderLevelMerchGross = 0;
  let discountThb = 0;
  let netMerchandiseThb = 0;
  let shippingFeeThb = 0;
  let grandTotalThb = 0;

  const paymentMap = new Map<
    PaymentStatus,
    { orderCount: number; jerseyCount: number; grandTotalThb: number }
  >(
    PAYMENT_STATUSES.map((s) => [
      s,
      { orderCount: 0, jerseyCount: 0, grandTotalThb: 0 }
    ])
  );
  const fulfillmentMap = new Map<
    FulfillmentStatus,
    { orderCount: number; jerseyCount: number; grandTotalThb: number }
  >(
    FULFILLMENT_STATUSES.map((s) => [
      s,
      { orderCount: 0, jerseyCount: 0, grandTotalThb: 0 }
    ])
  );
  const uniMap = new Map<string, SalesUniversityRow>();

  for (const order of matchedOrders) {
    orderCount += 1;
    orderLevelJerseyCount += order.item_count;
    orderLevelMerchGross += order.merchandise_subtotal_thb;
    discountThb += order.discount_thb;
    netMerchandiseThb += order.net_merchandise_thb;
    shippingFeeThb += order.shipping_fee_thb;
    grandTotalThb += order.total_thb;

    const pEntry = paymentMap.get(order.payment_status);
    if (pEntry) {
      pEntry.orderCount += 1;
      pEntry.jerseyCount += order.item_count;
      pEntry.grandTotalThb += order.total_thb;
    }

    const fEntry = fulfillmentMap.get(order.fulfillment_status);
    if (fEntry) {
      fEntry.orderCount += 1;
      fEntry.jerseyCount += order.item_count;
      fEntry.grandTotalThb += order.total_thb;
    }

    const existingUni = uniMap.get(order.university_id_snapshot) ?? {
      universityId: order.university_id_snapshot,
      universityNameEn: order.university_name_en_snapshot,
      universityNameTh: order.university_name_th_snapshot,
      orderCount: 0,
      jerseyCount: 0,
      merchandiseGrossThb: 0,
      discountThb: 0,
      netMerchandiseThb: 0,
      shippingFeeThb: 0,
      grandTotalThb: 0
    };
    existingUni.orderCount += 1;
    existingUni.jerseyCount += order.item_count;
    existingUni.merchandiseGrossThb += order.merchandise_subtotal_thb;
    existingUni.discountThb += order.discount_thb;
    existingUni.netMerchandiseThb += order.net_merchandise_thb;
    existingUni.shippingFeeThb += order.shipping_fee_thb;
    existingUni.grandTotalThb += order.total_thb;
    uniMap.set(order.university_id_snapshot, existingUni);
  }

  // Item-level breakdowns (Collection, Product, Size — strictly gross merchandise, never duplicating order-level discount/shipping).
  const bySize = createZeroSizeCounts();
  const colMap = new Map<
    string,
    { row: SalesCollectionRow; orderUuids: Set<string> }
  >();
  const prodMap = new Map<string, SalesProductRow>();
  let itemLevelJerseyCount = 0;
  let itemLevelMerchGross = 0;

  for (const item of matchingItems) {
    if (!isJerseySize(item.size)) continue;
    itemLevelJerseyCount += 1;
    itemLevelMerchGross += item.line_total_thb;
    bySize[item.size] += 1;

    const colEntry = colMap.get(item.collection_id_snapshot) ?? {
      row: {
        collectionId: item.collection_id_snapshot,
        universityId: item.university_id_snapshot,
        universityNameEn: item.university_name_en_snapshot,
        collectionName: item.collection_name_snapshot,
        orderCount: 0,
        jerseyCount: 0,
        merchandiseGrossThb: 0
      },
      orderUuids: new Set<string>()
    };
    colEntry.orderUuids.add(item.order_uuid);
    colEntry.row.jerseyCount += 1;
    colEntry.row.merchandiseGrossThb += item.line_total_thb;
    colMap.set(item.collection_id_snapshot, colEntry);

    const prodKey = `${item.collection_id_snapshot}:${item.product_id_snapshot}`;
    const prodEntry = prodMap.get(prodKey) ?? {
      productId: item.product_id_snapshot,
      collectionId: item.collection_id_snapshot,
      collectionName: item.collection_name_snapshot,
      universityNameEn: item.university_name_en_snapshot,
      productName: item.product_name_snapshot,
      color: item.color_snapshot,
      jerseyCount: 0,
      merchandiseGrossThb: 0,
      sizeQuantities: createZeroSizeCounts()
    };
    prodEntry.jerseyCount += 1;
    prodEntry.merchandiseGrossThb += item.line_total_thb;
    prodEntry.sizeQuantities[item.size] += 1;
    prodMap.set(prodKey, prodEntry);
  }

  const byCollection = Array.from(colMap.values())
    .map(({ row, orderUuids }) => ({
      ...row,
      orderCount: orderUuids.size
    }))
    .sort((a, b) => b.merchandiseGrossThb - a.merchandiseGrossThb);

  const byProduct = Array.from(prodMap.values()).sort(
    (a, b) => b.jerseyCount - a.jerseyCount
  );

  const byUniversity = Array.from(uniMap.values()).sort(
    (a, b) => b.grandTotalThb - a.grandTotalThb
  );

  const scopeParts = [
    paymentScope === "verified_only"
      ? "Verified payments only"
      : paymentScope === "verified_and_pending"
        ? "Verified + Pending/Review payments"
        : "All payment statuses",
    includeCancelled ? "Cancelled included" : "Cancelled excluded",
    filters.dateFrom || filters.dateTo
      ? `Bangkok dates ${filters.dateFrom || "start"} to ${filters.dateTo || "today"}`
      : "All dates"
  ];

  return {
    ok: true,
    loadedAt: new Date().toISOString(),
    hasItemLevelSubfilter,
    scopeDescription: scopeParts.join(" · "),
    statusOverview,
    totals: {
      orderCount,
      jerseyCount: hasItemLevelSubfilter
        ? itemLevelJerseyCount
        : orderLevelJerseyCount,
      merchandiseGrossThb: hasItemLevelSubfilter
        ? itemLevelMerchGross
        : orderLevelMerchGross,
      discountThb,
      netMerchandiseThb,
      shippingFeeThb,
      grandTotalThb
    },
    byPaymentStatus: PAYMENT_STATUSES.map((status) => ({
      status,
      ...(paymentMap.get(status) ?? {
        orderCount: 0,
        jerseyCount: 0,
        grandTotalThb: 0
      })
    })),
    byFulfillmentStatus: FULFILLMENT_STATUSES.map((status) => ({
      status,
      ...(fulfillmentMap.get(status) ?? {
        orderCount: 0,
        jerseyCount: 0,
        grandTotalThb: 0
      })
    })),
    byUniversity,
    byCollection,
    byProduct,
    bySize,
    options
  };
}

export async function generateSalesSummaryExcelBuffer(
  filters: SalesSummaryFilters = {}
): Promise<{ buffer: Buffer; filename: string }> {
  const [summary, { default: ExcelJS }] = await Promise.all([
    getAdminSalesSummary(filters, { includeOptions: false }),
    import("exceljs")
  ]);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "The King-Gallery";
  workbook.created = new Date(summary.loadedAt);

  // Sheet 1: Overview & Status
  const overview = workbook.addWorksheet("Overview", {
    views: [{ state: "frozen", ySplit: 1 }]
  });
  overview.columns = [
    { header: "Metric", key: "metric", width: 36, style: { numFmt: "@" } },
    { header: "Value", key: "value", width: 32 }
  ];
  const overviewRows: Array<{ metric: string; value: string | number }> = [
    { metric: "Export Scope", value: sanitizeSpreadsheetText(summary.scopeDescription) },
    { metric: "Matched Orders (Distinct)", value: summary.totals.orderCount },
    { metric: "Matched Jerseys", value: summary.totals.jerseyCount },
    { metric: "Gross Merchandise (THB)", value: summary.totals.merchandiseGrossThb },
    { metric: "Order Discounts (THB)", value: summary.totals.discountThb },
    { metric: "Net Merchandise (THB)", value: summary.totals.netMerchandiseThb },
    { metric: "Shipping Fees (THB)", value: summary.totals.shippingFeeThb },
    { metric: "Grand Total (THB)", value: summary.totals.grandTotalThb },
    { metric: "Status Overview — Verified Active Orders", value: summary.statusOverview.verifiedActiveOrders },
    { metric: "Status Overview — Pending/Review Orders", value: summary.statusOverview.pendingReviewOrders },
    { metric: "Status Overview — Rejected Orders", value: summary.statusOverview.rejectedOrders },
    { metric: "Status Overview — Cancelled Orders", value: summary.statusOverview.cancelledOrders }
  ];
  for (const r of overviewRows) {
    overview.addRow(r);
  }
  styleAdminWorksheet(overview, 2);

  // Sheet 2: By University
  const uniSheet = workbook.addWorksheet("By University", {
    views: [{ state: "frozen", ySplit: 1 }]
  });
  uniSheet.columns = [
    { header: "University (EN)", key: "nameEn", width: 24, style: { numFmt: "@" } },
    { header: "University (TH)", key: "nameTh", width: 30, style: { numFmt: "@" } },
    { header: "Orders", key: "orders", width: 12, style: { numFmt: "#,##0" } },
    { header: "Jerseys", key: "jerseys", width: 12, style: { numFmt: "#,##0" } },
    { header: "Gross Merch (THB)", key: "gross", width: 18, style: { numFmt: "#,##0" } },
    { header: "Discount (THB)", key: "discount", width: 16, style: { numFmt: "#,##0" } },
    { header: "Net Merch (THB)", key: "net", width: 18, style: { numFmt: "#,##0" } },
    { header: "Shipping (THB)", key: "shipping", width: 16, style: { numFmt: "#,##0" } },
    { header: "Grand Total (THB)", key: "total", width: 18, style: { numFmt: "#,##0" } }
  ];
  for (const row of summary.byUniversity) {
    uniSheet.addRow({
      nameEn: sanitizeSpreadsheetText(row.universityNameEn),
      nameTh: sanitizeSpreadsheetText(row.universityNameTh),
      orders: row.orderCount,
      jerseys: row.jerseyCount,
      gross: row.merchandiseGrossThb,
      discount: row.discountThb,
      net: row.netMerchandiseThb,
      shipping: row.shippingFeeThb,
      total: row.grandTotalThb
    });
  }
  styleAdminWorksheet(uniSheet, 9);

  // Sheet 3: By Collection (Gross Merchandise — never duplicates order-level discount/shipping)
  const colSheet = workbook.addWorksheet("By Collection", {
    views: [{ state: "frozen", ySplit: 1 }]
  });
  colSheet.columns = [
    { header: "University", key: "uni", width: 22, style: { numFmt: "@" } },
    { header: "Collection", key: "col", width: 26, style: { numFmt: "@" } },
    { header: "Orders", key: "orders", width: 12, style: { numFmt: "#,##0" } },
    { header: "Jerseys", key: "jerseys", width: 12, style: { numFmt: "#,##0" } },
    { header: "Gross Merch (THB)", key: "gross", width: 20, style: { numFmt: "#,##0" } }
  ];
  for (const row of summary.byCollection) {
    colSheet.addRow({
      uni: sanitizeSpreadsheetText(row.universityNameEn),
      col: sanitizeSpreadsheetText(row.collectionName),
      orders: row.orderCount,
      jerseys: row.jerseyCount,
      gross: row.merchandiseGrossThb
    });
  }
  styleAdminWorksheet(colSheet, 5);

  // Sheet 4: By Product & Size Matrix
  const prodSheet = workbook.addWorksheet("By Product & Size", {
    views: [{ state: "frozen", xSplit: 2, ySplit: 1 }]
  });
  prodSheet.columns = [
    { header: "University", key: "uni", width: 20, style: { numFmt: "@" } },
    { header: "Collection", key: "col", width: 22, style: { numFmt: "@" } },
    { header: "Product ID", key: "pid", width: 18, style: { numFmt: "@" } },
    { header: "Product", key: "name", width: 24, style: { numFmt: "@" } },
    { header: "Color", key: "color", width: 16, style: { numFmt: "@" } },
    ...JERSEY_SIZES.map((sz) => ({
      header: sz,
      key: `sz_${sz}`,
      width: 8,
      style: { numFmt: "#,##0" }
    })),
    { header: "Total Jerseys", key: "jerseys", width: 14, style: { numFmt: "#,##0" } },
    { header: "Gross Merch (THB)", key: "gross", width: 18, style: { numFmt: "#,##0" } }
  ];
  for (const row of summary.byProduct) {
    const record: Record<string, string | number> = {
      uni: sanitizeSpreadsheetText(row.universityNameEn),
      col: sanitizeSpreadsheetText(row.collectionName),
      pid: sanitizeSpreadsheetText(row.productId),
      name: sanitizeSpreadsheetText(row.productName),
      color: sanitizeSpreadsheetText(row.color),
      jerseys: row.jerseyCount,
      gross: row.merchandiseGrossThb
    };
    for (const sz of JERSEY_SIZES) {
      record[`sz_${sz}`] = row.sizeQuantities[sz] ?? 0;
    }
    prodSheet.addRow(record);
  }
  styleAdminWorksheet(prodSheet, 7 + JERSEY_SIZES.length);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    filename: `king-gallery-sales-summary-${getTodayBangkokFilenameDate()}.xlsx`
  };
}
