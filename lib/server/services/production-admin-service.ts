import "server-only";

import type {
  ProductionFilterOptions,
  ProductionFilters,
  ProductionFulfillmentFilter,
  ProductionJerseyRow,
  ProductionListResponse,
  ProductionPaymentScope
} from "@/lib/admin/production";
import type { FulfillmentStatus, PaymentStatus } from "@/lib/domain/orders";
import { isJerseySize } from "@/lib/domain/sizes";
import { DatabaseError, extractSafeDatabaseDiagnostics } from "@/lib/server/errors";
import {
  getTodayBangkokFilenameDate,
  sanitizeSpreadsheetText,
  styleAdminWorksheet
} from "@/lib/server/excel/spreadsheet-safety";
import { isFulfillmentStatus } from "@/lib/server/services/order-admin-service";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";
import { bangkokDateRangeToUtcBounds } from "@/lib/server/supabase/order-admin-repository";

export function parseProductionQueryParams(url: URL): ProductionFilters {
  const paymentScopeRaw = url.searchParams.get("paymentScope");
  const paymentScope: ProductionPaymentScope =
    paymentScopeRaw === "all_non_rejected" || paymentScopeRaw === "all"
      ? paymentScopeRaw
      : "verified_only";

  const fulfillmentRaw = url.searchParams.get("fulfillmentStatus");
  const fulfillmentStatus: ProductionFulfillmentFilter =
    fulfillmentRaw === "all" || fulfillmentRaw === "all_active"
      ? fulfillmentRaw
      : isFulfillmentStatus(fulfillmentRaw)
        ? fulfillmentRaw
        : "all_active";

  const sizeRaw = url.searchParams.get("size");
  const pageRaw = Number(url.searchParams.get("page") ?? "1");
  const pageSizeRaw = Number(url.searchParams.get("pageSize") ?? "50");

  return {
    search: url.searchParams.get("search") ?? undefined,
    universityId: url.searchParams.get("universityId") ?? undefined,
    collectionId: url.searchParams.get("collectionId") ?? undefined,
    productId: url.searchParams.get("productId") ?? undefined,
    size: sizeRaw && isJerseySize(sizeRaw) ? sizeRaw : "all",
    paymentScope,
    fulfillmentStatus,
    dateFrom: url.searchParams.get("dateFrom") ?? undefined,
    dateTo: url.searchParams.get("dateTo") ?? undefined,
    page: Number.isFinite(pageRaw) ? pageRaw : 1,
    pageSize: Number.isFinite(pageSizeRaw) ? pageSizeRaw : 50
  };
}

type OrderScopeRow = {
  id: string;
  order_id: string;
  created_at: string;
  payment_status: PaymentStatus;
  fulfillment_status: FulfillmentStatus;
  university_id_snapshot: string;
  university_name_en_snapshot: string;
  university_name_th_snapshot: string;
};

type ItemProductionRow = {
  order_uuid: string;
  order_id: string;
  item_id: string;
  sequence_number: number;
  university_id_snapshot: string;
  university_name_en_snapshot: string;
  university_name_th_snapshot: string;
  collection_id_snapshot: string;
  collection_name_snapshot: string;
  product_id_snapshot: string;
  product_name_snapshot: string;
  color_snapshot: string;
  size: string;
  printed_name: string;
  printed_number: string;
};

const CHUNK_SIZE = 1000;
const MAX_PRODUCTION_ROWS = 50_000;

async function fetchMatchingOrdersForProduction(
  filters: ProductionFilters
): Promise<OrderScopeRow[]> {
  const client = getSupabaseServiceClient();
  const { fromIso, toExclusiveIso } = bangkokDateRangeToUtcBounds(
    filters.dateFrom,
    filters.dateTo
  );

  const paymentScope = filters.paymentScope ?? "verified_only";
  const fulfillmentFilter = filters.fulfillmentStatus ?? "all_active";

  const results: OrderScopeRow[] = [];
  let offset = 0;

  while (offset < MAX_PRODUCTION_ROWS) {
    let query = client
      .from("orders")
      .select(
        [
          "id",
          "order_id",
          "created_at",
          "payment_status",
          "fulfillment_status",
          "university_id_snapshot",
          "university_name_en_snapshot",
          "university_name_th_snapshot"
        ].join(", ")
      )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });

    if (paymentScope === "verified_only") {
      query = query.eq("payment_status", "verified");
    } else if (paymentScope === "all_non_rejected") {
      query = query.neq("payment_status", "rejected");
    }

    if (fulfillmentFilter === "all_active") {
      query = query.neq("fulfillment_status", "cancelled");
    } else if (fulfillmentFilter !== "all") {
      query = query.eq("fulfillment_status", fulfillmentFilter);
    }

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
        "Production orders query failed",
        extractSafeDatabaseDiagnostics(error, "production-orders")
      );
      throw new DatabaseError("Unable to load production orders.", error);
    }

    const batch = (data ?? []) as unknown as OrderScopeRow[];
    results.push(...batch);
    if (batch.length < CHUNK_SIZE) {
      break;
    }
    offset += CHUNK_SIZE;
  }

  return results;
}

async function fetchItemsForOrderUuids(
  orderUuids: readonly string[],
  filters: ProductionFilters
): Promise<ItemProductionRow[]> {
  if (orderUuids.length === 0) return [];
  const client = getSupabaseServiceClient();
  const rows: ItemProductionRow[] = [];

  // Batch UUID filters to keep PostgREST URL length safely bounded and execute
  // batches with bounded concurrency instead of serial round-trips.
  const UUID_BATCH_SIZE = 150;
  const CONCURRENCY = 4;
  const slices: string[][] = [];
  for (let i = 0; i < orderUuids.length; i += UUID_BATCH_SIZE) {
    slices.push(orderUuids.slice(i, i + UUID_BATCH_SIZE));
  }

  for (let s = 0; s < slices.length; s += CONCURRENCY) {
    if (rows.length >= MAX_PRODUCTION_ROWS) break;
    const group = slices.slice(s, s + CONCURRENCY);
    const groupResults = await Promise.all(
      group.map(async (slice) => {
        const batchRows: ItemProductionRow[] = [];
        let offset = 0;
        while (batchRows.length < MAX_PRODUCTION_ROWS) {
          let query = client
            .from("order_items")
            .select(
              [
                "order_uuid",
                "order_id",
                "item_id",
                "sequence_number",
                "university_id_snapshot",
                "university_name_en_snapshot",
                "university_name_th_snapshot",
                "collection_id_snapshot",
                "collection_name_snapshot",
                "product_id_snapshot",
                "product_name_snapshot",
                "color_snapshot",
                "size",
                "printed_name",
                "printed_number"
              ].join(", ")
            )
            .in("order_uuid", slice)
            .order("order_id", { ascending: true })
            .order("sequence_number", { ascending: true });

          if (filters.collectionId && filters.collectionId !== "all") {
            query = query.eq("collection_id_snapshot", filters.collectionId);
          }
          if (filters.productId && filters.productId !== "all") {
            query = query.eq("product_id_snapshot", filters.productId);
          }
          if (filters.size && filters.size !== "all") {
            query = query.eq("size", filters.size);
          }

          const { data, error } = await query.range(
            offset,
            offset + CHUNK_SIZE - 1
          );
          if (error) {
            console.error(
              "Production order items query failed",
              extractSafeDatabaseDiagnostics(error, "production-items")
            );
            throw new DatabaseError("Unable to load production items.", error);
          }

          const batch = (data ?? []) as unknown as ItemProductionRow[];
          batchRows.push(...batch);
          if (batch.length < CHUNK_SIZE) {
            break;
          }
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

async function loadProductionFilterOptions(): Promise<ProductionFilterOptions> {
  const client = getSupabaseServiceClient();
  const { data, error } = await client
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

  if (error) {
    console.error(
      "Production filter options query failed",
      extractSafeDatabaseDiagnostics(error, "production-filter-options")
    );
    return { universities: [], collections: [], products: [] };
  }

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

async function resolveFilteredProductionRows(
  filters: ProductionFilters
): Promise<ProductionJerseyRow[]> {
  const orders = await fetchMatchingOrdersForProduction(filters);
  if (orders.length === 0) return [];

  const orderByUuid = new Map(orders.map((order) => [order.id, order]));
  const items = await fetchItemsForOrderUuids(
    orders.map((o) => o.id),
    filters
  );

  const searchLower = filters.search?.trim().toLowerCase() ?? "";
  const projected: ProductionJerseyRow[] = [];

  for (const item of items) {
    if (!isJerseySize(item.size)) continue;
    const order = orderByUuid.get(item.order_uuid);
    if (!order) continue;

    if (searchLower) {
      const haystack = [
        item.order_id,
        item.university_name_en_snapshot,
        item.collection_name_snapshot,
        item.product_id_snapshot,
        item.product_name_snapshot,
        item.color_snapshot,
        item.printed_name,
        item.printed_number
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(searchLower)) {
        continue;
      }
    }

    projected.push({
      itemId: item.item_id,
      orderId: item.order_id,
      orderCreatedAt: order.created_at,
      paymentStatus: order.payment_status,
      fulfillmentStatus: order.fulfillment_status,
      sequenceNumber: item.sequence_number,
      universityId: item.university_id_snapshot,
      universityNameEn: item.university_name_en_snapshot,
      universityNameTh: item.university_name_th_snapshot,
      collectionId: item.collection_id_snapshot,
      collectionName: item.collection_name_snapshot,
      productId: item.product_id_snapshot,
      productName: item.product_name_snapshot,
      color: item.color_snapshot,
      size: item.size,
      printedName: item.printed_name,
      printedNumber: item.printed_number
    });
  }

  // Deterministic production sheet ordering: newest orders first, then sequence #1..N.
  projected.sort((a, b) => {
    const timeDiff = b.orderCreatedAt.localeCompare(a.orderCreatedAt);
    if (timeDiff !== 0) return timeDiff;
    const orderDiff = a.orderId.localeCompare(b.orderId);
    if (orderDiff !== 0) return orderDiff;
    return a.sequenceNumber - b.sequenceNumber;
  });

  return projected;
}

export async function listProductionJerseys(
  filters: ProductionFilters = {},
  opts: { includeOptions?: boolean } = {}
): Promise<ProductionListResponse> {
  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const pageSize = Math.min(100, Math.max(10, Math.floor(filters.pageSize ?? 50)));
  const includeOptions = opts.includeOptions ?? true;

  const [allRows, options] = await Promise.all([
    resolveFilteredProductionRows(filters),
    includeOptions
      ? loadProductionFilterOptions()
      : Promise.resolve<ProductionFilterOptions>({
          universities: [],
          collections: [],
          products: []
        })
  ]);

  const totalCount = allRows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const distinctOrders = new Set(allRows.map((row) => row.orderId)).size;

  return {
    ok: true,
    rows: allRows.slice(start, start + pageSize),
    page: safePage,
    pageSize,
    totalCount,
    totalPages,
    orderCount: distinctOrders,
    options
  };
}

/**
 * Generates the factory production Excel workbook (.xlsx) containing strictly
 * the 8 approved production columns per PROJECT_SPEC.md Section 7:
 * Order ID, University, Collection, Product, Color, Size, Name, Number.
 *
 * Explicitly excludes all customer contact data, addresses, slips, and notes.
 * Preserves literal text and leading zeros in printed numbers and defends
 * against spreadsheet formula injection.
 */
export async function generateProductionExcelBuffer(
  filters: ProductionFilters = {}
): Promise<{ buffer: Buffer; filename: string; rowCount: number }> {
  const [rows, { default: ExcelJS }] = await Promise.all([
    resolveFilteredProductionRows(filters),
    import("exceljs")
  ]);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "The King-Gallery";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Production Sheet", {
    views: [{ state: "frozen", xSplit: 1, ySplit: 1 }]
  });

  sheet.columns = [
    { header: "Order ID", key: "orderId", width: 24, style: { numFmt: "@" } },
    { header: "University", key: "university", width: 22, style: { numFmt: "@" } },
    { header: "Collection", key: "collection", width: 24, style: { numFmt: "@" } },
    { header: "Product", key: "product", width: 26, style: { numFmt: "@" } },
    { header: "Color", key: "color", width: 18, style: { numFmt: "@" } },
    { header: "Size", key: "size", width: 10, style: { numFmt: "@" } },
    { header: "Name", key: "printedName", width: 20, style: { numFmt: "@" } },
    { header: "Number", key: "printedNumber", width: 16, style: { numFmt: "@" } }
  ];

  for (const row of rows) {
    const added = sheet.addRow({
      orderId: sanitizeSpreadsheetText(row.orderId),
      university: sanitizeSpreadsheetText(row.universityNameEn),
      collection: sanitizeSpreadsheetText(row.collectionName),
      product: sanitizeSpreadsheetText(row.productName),
      color: sanitizeSpreadsheetText(row.color),
      size: sanitizeSpreadsheetText(row.size),
      printedName: sanitizeSpreadsheetText(row.printedName),
      printedNumber: sanitizeSpreadsheetText(row.printedNumber)
    });
    added.eachCell((cell) => {
      cell.numFmt = "@";
      cell.font = { name: "Calibri", size: 11 };
      cell.alignment = { vertical: "top", wrapText: true };
    });
  }

  styleAdminWorksheet(sheet, 8);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  const filename = `king-gallery-production-${getTodayBangkokFilenameDate()}.xlsx`;

  return {
    buffer: Buffer.from(arrayBuffer),
    filename,
    rowCount: rows.length
  };
}
