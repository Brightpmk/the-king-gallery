import "server-only";

import {
  ADMIN_DATA_TABLES,
  ADMIN_DATA_TABLE_IDS,
  type AdminDataPageResponse,
  type AdminDataRow,
  type AdminDataTableId
} from "@/lib/admin/data";
import { DatabaseError, extractSafeDatabaseDiagnostics } from "@/lib/server/errors";
import {
  formatSpreadsheetBangkokDateTime,
  getTodayBangkokFilenameDate,
  sanitizeSpreadsheetText,
  styleAdminWorksheet
} from "@/lib/server/excel/spreadsheet-safety";
import { getSupabaseServiceClient } from "@/lib/server/supabase/client";
import { bangkokDateRangeToUtcBounds } from "@/lib/server/supabase/order-admin-repository";

const CHUNK_SIZE = 1000;
const MAX_EXPORT_ROWS_PER_TABLE = 50_000;

export type AdminDataQueryParams = {
  table: AdminDataTableId;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
  includeCounts?: boolean;
};

function escapePostgrestIlike(raw: string): string {
  return raw
    .replace(/[%_\\]/g, "\\$&")
    .replace(/[(),]/g, " ")
    .trim();
}

const DATA_ORDERS_SELECT = [
  "order_id",
  "created_at",
  "transfer_at",
  "university_name_en_snapshot",
  "full_name",
  "phone",
  "instagram",
  "delivery_method",
  "shipping_address",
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
  "tracking_number",
  "staff_notes"
].join(", ");

const DATA_ORDER_ITEMS_SELECT = [
  "item_id",
  "order_id",
  "sequence_number",
  "created_at",
  "university_name_en_snapshot",
  "collection_name_snapshot",
  "product_id_snapshot",
  "product_name_snapshot",
  "color_snapshot",
  "size",
  "printed_name",
  "printed_number",
  "base_price_thb",
  "size_surcharge_thb",
  "unit_price_thb",
  "line_total_thb"
].join(", ");

function mapDataOrderRow(r: Record<string, unknown>): AdminDataRow {
  return {
    order_id: String(r.order_id ?? ""),
    created_at: String(r.created_at ?? ""),
    transfer_at: String(r.transfer_at ?? ""),
    university_name_en: String(r.university_name_en_snapshot ?? ""),
    full_name: String(r.full_name ?? ""),
    phone: String(r.phone ?? ""),
    instagram: r.instagram ? String(r.instagram) : null,
    delivery_method: String(r.delivery_method ?? ""),
    shipping_address: r.shipping_address ? String(r.shipping_address) : null,
    pickup_point_label: r.pickup_point_label_snapshot
      ? String(r.pickup_point_label_snapshot)
      : null,
    item_count: Number(r.item_count ?? 0),
    merchandise_subtotal_thb: Number(r.merchandise_subtotal_thb ?? 0),
    discount_thb: Number(r.discount_thb ?? 0),
    net_merchandise_thb: Number(r.net_merchandise_thb ?? 0),
    shipping_fee_thb: Number(r.shipping_fee_thb ?? 0),
    total_thb: Number(r.total_thb ?? 0),
    payment_status: String(r.payment_status ?? ""),
    fulfillment_status: String(r.fulfillment_status ?? ""),
    shipping_provider: r.shipping_provider ? String(r.shipping_provider) : null,
    tracking_number: r.tracking_number ? String(r.tracking_number) : null,
    staff_notes: r.staff_notes ? String(r.staff_notes) : null
  };
}

function mapDataOrderItemRow(r: Record<string, unknown>): AdminDataRow {
  return {
    item_id: String(r.item_id ?? ""),
    order_id: String(r.order_id ?? ""),
    sequence_number: Number(r.sequence_number ?? 0),
    created_at: String(r.created_at ?? ""),
    university_name_en: String(r.university_name_en_snapshot ?? ""),
    collection_name: String(r.collection_name_snapshot ?? ""),
    product_id: String(r.product_id_snapshot ?? ""),
    product_name: String(r.product_name_snapshot ?? ""),
    color: String(r.color_snapshot ?? ""),
    size: String(r.size ?? ""),
    printed_name: String(r.printed_name ?? ""),
    printed_number: String(r.printed_number ?? ""),
    base_price_thb: Number(r.base_price_thb ?? 0),
    size_surcharge_thb: Number(r.size_surcharge_thb ?? 0),
    unit_price_thb: Number(r.unit_price_thb ?? 0),
    line_total_thb: Number(r.line_total_thb ?? 0)
  };
}

async function fetchPaginatedOrderOrItemRows(params: {
  table: "orders" | "order_items";
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  page: number;
  pageSize: number;
}): Promise<{ rows: AdminDataRow[]; totalCount: number }> {
  const client = getSupabaseServiceClient();
  const { fromIso, toExclusiveIso } = bangkokDateRangeToUtcBounds(
    params.dateFrom,
    params.dateTo
  );
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;
  const safeSearch = params.search ? escapePostgrestIlike(params.search) : "";

  if (params.table === "orders") {
    let query = client
      .from("orders")
      .select(DATA_ORDERS_SELECT, { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });

    if (fromIso) query = query.gte("created_at", fromIso);
    if (toExclusiveIso) query = query.lt("created_at", toExclusiveIso);
    if (safeSearch) {
      const pattern = `%${safeSearch}%`;
      query = query.or(
        [
          `order_id.ilike.${pattern}`,
          `full_name.ilike.${pattern}`,
          `phone.ilike.${pattern}`,
          `instagram.ilike.${pattern}`,
          `university_name_en_snapshot.ilike.${pattern}`,
          `pickup_point_label_snapshot.ilike.${pattern}`,
          `shipping_address.ilike.${pattern}`,
          `payment_status.ilike.${pattern}`,
          `fulfillment_status.ilike.${pattern}`,
          `shipping_provider.ilike.${pattern}`,
          `tracking_number.ilike.${pattern}`,
          `staff_notes.ilike.${pattern}`
        ].join(",")
      );
    }

    const { data, error, count } = await query.range(from, to);
    if (error) {
      console.error(
        "Admin data paginated orders query failed",
        extractSafeDatabaseDiagnostics(error, "admin-data-orders-page")
      );
      throw new DatabaseError("Unable to load orders table.", error);
    }

    return {
      rows: ((data ?? []) as unknown as Array<Record<string, unknown>>).map(
        mapDataOrderRow
      ),
      totalCount: count ?? 0
    };
  }

  let query = client
    .from("order_items")
    .select(DATA_ORDER_ITEMS_SELECT, { count: "exact" })
    .order("created_at", { ascending: false })
    .order("sequence_number", { ascending: true });

  if (fromIso) query = query.gte("created_at", fromIso);
  if (toExclusiveIso) query = query.lt("created_at", toExclusiveIso);
  if (safeSearch) {
    const pattern = `%${safeSearch}%`;
    query = query.or(
      [
        `item_id.ilike.${pattern}`,
        `order_id.ilike.${pattern}`,
        `university_name_en_snapshot.ilike.${pattern}`,
        `collection_name_snapshot.ilike.${pattern}`,
        `product_id_snapshot.ilike.${pattern}`,
        `product_name_snapshot.ilike.${pattern}`,
        `color_snapshot.ilike.${pattern}`,
        `size.ilike.${pattern}`,
        `printed_name.ilike.${pattern}`,
        `printed_number.ilike.${pattern}`
      ].join(",")
    );
  }

  const { data, error, count } = await query.range(from, to);
  if (error) {
    console.error(
      "Admin data paginated order_items query failed",
      extractSafeDatabaseDiagnostics(error, "admin-data-order-items-page")
    );
    throw new DatabaseError("Unable to load order items table.", error);
  }

  return {
    rows: ((data ?? []) as unknown as Array<Record<string, unknown>>).map(
      mapDataOrderItemRow
    ),
    totalCount: count ?? 0
  };
}

type SharedCatalogLookup = {
  unis: Array<Record<string, unknown>>;
  cols: Array<Record<string, unknown>>;
};

async function fetchCatalogLookup(): Promise<SharedCatalogLookup> {
  const client = getSupabaseServiceClient();
  const [{ data: unis, error: uniError }, { data: cols, error: colError }] =
    await Promise.all([
      client
        .from("universities")
        .select("id, slug, name_en, name_th, active, sort_order")
        .order("sort_order", { ascending: true }),
      client
        .from("collections")
        .select(
          "id, university_id, slug, name, active, show_when_closed, default_price_thb, sort_order"
        )
        .order("sort_order", { ascending: true })
    ]);

  if (uniError) {
    throw new DatabaseError("Unable to load universities table.", uniError);
  }
  if (colError) {
    throw new DatabaseError("Unable to load collections table.", colError);
  }

  return {
    unis: (unis ?? []) as Array<Record<string, unknown>>,
    cols: (cols ?? []) as Array<Record<string, unknown>>
  };
}

async function fetchAllRowsForTable(
  table: AdminDataTableId,
  dateRange: { dateFrom?: string; dateTo?: string } = {},
  sharedCatalogPromise?: Promise<SharedCatalogLookup>
): Promise<AdminDataRow[]> {
  const client = getSupabaseServiceClient();
  const { fromIso, toExclusiveIso } = bangkokDateRangeToUtcBounds(
    dateRange.dateFrom,
    dateRange.dateTo
  );

  if (table === "orders") {
    const out: AdminDataRow[] = [];
    let offset = 0;
    while (offset < MAX_EXPORT_ROWS_PER_TABLE) {
      // Explicitly omit slip_file_id, submission_key, and request_fingerprint!
      let query = client
        .from("orders")
        .select(
          [
            "order_id",
            "created_at",
            "transfer_at",
            "university_name_en_snapshot",
            "full_name",
            "phone",
            "instagram",
            "delivery_method",
            "shipping_address",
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
            "tracking_number",
            "staff_notes"
          ].join(", ")
        )
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });

      if (fromIso) query = query.gte("created_at", fromIso);
      if (toExclusiveIso) query = query.lt("created_at", toExclusiveIso);

      const { data, error } = await query.range(offset, offset + CHUNK_SIZE - 1);
      if (error) {
        console.error(
          "Admin data orders query failed",
          extractSafeDatabaseDiagnostics(error, "admin-data-orders")
        );
        throw new DatabaseError("Unable to load orders table.", error);
      }

      const batch = (data ?? []) as unknown as Array<Record<string, unknown>>;
      for (const r of batch) {
        out.push({
          order_id: String(r.order_id ?? ""),
          created_at: String(r.created_at ?? ""),
          transfer_at: String(r.transfer_at ?? ""),
          university_name_en: String(r.university_name_en_snapshot ?? ""),
          full_name: String(r.full_name ?? ""),
          phone: String(r.phone ?? ""),
          instagram: r.instagram ? String(r.instagram) : null,
          delivery_method: String(r.delivery_method ?? ""),
          shipping_address: r.shipping_address ? String(r.shipping_address) : null,
          pickup_point_label: r.pickup_point_label_snapshot
            ? String(r.pickup_point_label_snapshot)
            : null,
          item_count: Number(r.item_count ?? 0),
          merchandise_subtotal_thb: Number(r.merchandise_subtotal_thb ?? 0),
          discount_thb: Number(r.discount_thb ?? 0),
          net_merchandise_thb: Number(r.net_merchandise_thb ?? 0),
          shipping_fee_thb: Number(r.shipping_fee_thb ?? 0),
          total_thb: Number(r.total_thb ?? 0),
          payment_status: String(r.payment_status ?? ""),
          fulfillment_status: String(r.fulfillment_status ?? ""),
          shipping_provider: r.shipping_provider
            ? String(r.shipping_provider)
            : null,
          tracking_number: r.tracking_number ? String(r.tracking_number) : null,
          staff_notes: r.staff_notes ? String(r.staff_notes) : null
        });
      }
      if (batch.length < CHUNK_SIZE) break;
      offset += CHUNK_SIZE;
    }
    return out;
  }

  if (table === "order_items") {
    const out: AdminDataRow[] = [];
    let offset = 0;
    while (offset < MAX_EXPORT_ROWS_PER_TABLE) {
      let query = client
        .from("order_items")
        .select(
          [
            "item_id",
            "order_id",
            "sequence_number",
            "created_at",
            "university_name_en_snapshot",
            "collection_name_snapshot",
            "product_id_snapshot",
            "product_name_snapshot",
            "color_snapshot",
            "size",
            "printed_name",
            "printed_number",
            "base_price_thb",
            "size_surcharge_thb",
            "unit_price_thb",
            "line_total_thb"
          ].join(", ")
        )
        .order("created_at", { ascending: false })
        .order("sequence_number", { ascending: true });

      if (fromIso) query = query.gte("created_at", fromIso);
      if (toExclusiveIso) query = query.lt("created_at", toExclusiveIso);

      const { data, error } = await query.range(offset, offset + CHUNK_SIZE - 1);
      if (error) {
        console.error(
          "Admin data order_items query failed",
          extractSafeDatabaseDiagnostics(error, "admin-data-order-items")
        );
        throw new DatabaseError("Unable to load order items table.", error);
      }

      const batch = (data ?? []) as unknown as Array<Record<string, unknown>>;
      for (const r of batch) {
        out.push({
          item_id: String(r.item_id ?? ""),
          order_id: String(r.order_id ?? ""),
          sequence_number: Number(r.sequence_number ?? 0),
          created_at: String(r.created_at ?? ""),
          university_name_en: String(r.university_name_en_snapshot ?? ""),
          collection_name: String(r.collection_name_snapshot ?? ""),
          product_id: String(r.product_id_snapshot ?? ""),
          product_name: String(r.product_name_snapshot ?? ""),
          color: String(r.color_snapshot ?? ""),
          size: String(r.size ?? ""),
          printed_name: String(r.printed_name ?? ""),
          printed_number: String(r.printed_number ?? ""),
          base_price_thb: Number(r.base_price_thb ?? 0),
          size_surcharge_thb: Number(r.size_surcharge_thb ?? 0),
          unit_price_thb: Number(r.unit_price_thb ?? 0),
          line_total_thb: Number(r.line_total_thb ?? 0)
        });
      }
      if (batch.length < CHUNK_SIZE) break;
      offset += CHUNK_SIZE;
    }
    return out;
  }

  // Catalog tables (universities, collections, products, pickup_points)
  const { unis, cols } = await (sharedCatalogPromise ?? fetchCatalogLookup());

  const uniNameById = new Map<string, string>();
  for (const u of unis) {
    uniNameById.set(String(u.id), String(u.name_en ?? ""));
  }
  const colNameById = new Map<string, string>();
  for (const c of cols) {
    colNameById.set(String(c.id), String(c.name ?? ""));
  }

  if (table === "universities") {
    return unis.map((u) => ({
      slug: String(u.slug ?? ""),
      name_en: String(u.name_en ?? ""),
      name_th: String(u.name_th ?? ""),
      active: Boolean(u.active),
      sort_order: Number(u.sort_order ?? 0)
    }));
  }

  if (table === "collections") {
    return cols.map((c) => ({
      university_name_en: uniNameById.get(String(c.university_id)) ?? "",
      slug: String(c.slug ?? ""),
      name: String(c.name ?? ""),
      active: Boolean(c.active),
      show_when_closed: Boolean(c.show_when_closed),
      default_price_thb:
        c.default_price_thb === null ? null : Number(c.default_price_thb),
      sort_order: Number(c.sort_order ?? 0)
    }));
  }

  if (table === "products") {
    const { data: prods, error } = await client
      .from("products")
      .select(
        "product_id, collection_id, name, color, base_price_thb, available_sizes, active, sort_order"
      )
      .order("sort_order", { ascending: true });
    if (error) {
      throw new DatabaseError("Unable to load products table.", error);
    }
    return ((prods ?? []) as Array<Record<string, unknown>>).map((p) => ({
      product_id: String(p.product_id ?? ""),
      collection_name: colNameById.get(String(p.collection_id)) ?? "",
      name: String(p.name ?? ""),
      color: String(p.color ?? ""),
      base_price_thb: Number(p.base_price_thb ?? 0),
      available_sizes: Array.isArray(p.available_sizes)
        ? p.available_sizes.join(", ")
        : "",
      active: Boolean(p.active),
      sort_order: Number(p.sort_order ?? 0)
    }));
  }

  const { data: pickups, error } = await client
    .from("pickup_points")
    .select("university_id, label, location_instructions, active, sort_order")
    .order("sort_order", { ascending: true });
  if (error) {
    throw new DatabaseError("Unable to load pickup points table.", error);
  }
  return ((pickups ?? []) as Array<Record<string, unknown>>).map((pt) => ({
    university_name_en: uniNameById.get(String(pt.university_id)) ?? "",
    label: String(pt.label ?? ""),
    location_instructions: String(pt.location_instructions ?? ""),
    active: Boolean(pt.active),
    sort_order: Number(pt.sort_order ?? 0)
  }));
}

async function fetchTableCounts(dateRange: {
  dateFrom?: string;
  dateTo?: string;
}): Promise<Record<AdminDataTableId, number>> {
  const client = getSupabaseServiceClient();
  const { fromIso, toExclusiveIso } = bangkokDateRangeToUtcBounds(
    dateRange.dateFrom,
    dateRange.dateTo
  );

  let ordersQ = client.from("orders").select("id", { count: "exact", head: true });
  let itemsQ = client
    .from("order_items")
    .select("id", { count: "exact", head: true });
  if (fromIso) {
    ordersQ = ordersQ.gte("created_at", fromIso);
    itemsQ = itemsQ.gte("created_at", fromIso);
  }
  if (toExclusiveIso) {
    ordersQ = ordersQ.lt("created_at", toExclusiveIso);
    itemsQ = itemsQ.lt("created_at", toExclusiveIso);
  }

  const [ordersC, itemsC, unisC, colsC, prodsC, pickupsC] = await Promise.all([
    ordersQ,
    itemsQ,
    client.from("universities").select("id", { count: "exact", head: true }),
    client.from("collections").select("id", { count: "exact", head: true }),
    client.from("products").select("id", { count: "exact", head: true }),
    client.from("pickup_points").select("id", { count: "exact", head: true })
  ]);

  return {
    orders: ordersC.count ?? 0,
    order_items: itemsC.count ?? 0,
    universities: unisC.count ?? 0,
    collections: colsC.count ?? 0,
    products: prodsC.count ?? 0,
    pickup_points: pickupsC.count ?? 0
  };
}

export async function getAdminDataPage(
  params: AdminDataQueryParams
): Promise<AdminDataPageResponse> {
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(100, Math.max(10, Math.floor(params.pageSize ?? 50)));
  const includeCounts = params.includeCounts ?? true;

  const emptyCounts: Record<AdminDataTableId, number> = {
    orders: 0,
    order_items: 0,
    universities: 0,
    collections: 0,
    products: 0,
    pickup_points: 0
  };

  // Use true SQL server-side pagination & filtering for orders and order_items
  // so viewing /admin/data never downloads up to 50,000 rows into memory.
  if (params.table === "orders" || params.table === "order_items") {
    const [paged, counts] = await Promise.all([
      fetchPaginatedOrderOrItemRows({
        table: params.table,
        search: params.search,
        dateFrom: params.dateFrom,
        dateTo: params.dateTo,
        page,
        pageSize
      }),
      includeCounts
        ? fetchTableCounts({ dateFrom: params.dateFrom, dateTo: params.dateTo })
        : Promise.resolve(emptyCounts)
    ]);

    const totalPages = Math.max(1, Math.ceil(paged.totalCount / pageSize));
    const safePage = Math.min(page, totalPages);

    return {
      ok: true,
      loadedAt: new Date().toISOString(),
      table: params.table,
      rows: paged.rows,
      page: safePage,
      pageSize,
      totalCount: paged.totalCount,
      totalPages,
      counts
    };
  }

  const [allRows, counts] = await Promise.all([
    fetchAllRowsForTable(params.table, {
      dateFrom: params.dateFrom,
      dateTo: params.dateTo
    }),
    includeCounts
      ? fetchTableCounts({ dateFrom: params.dateFrom, dateTo: params.dateTo })
      : Promise.resolve(emptyCounts)
  ]);

  const searchLower = params.search?.trim().toLowerCase() ?? "";
  const filtered = searchLower
    ? allRows.filter((row) =>
        Object.values(row).some(
          (val) =>
            val !== null &&
            val !== undefined &&
            String(val).toLowerCase().includes(searchLower)
        )
      )
    : allRows;

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    ok: true,
    loadedAt: new Date().toISOString(),
    table: params.table,
    rows: filtered.slice(start, start + pageSize),
    page: safePage,
    pageSize,
    totalCount,
    totalPages,
    counts
  };
}

/**
 * Generates a staff-only multi-sheet operational Excel workbook (.xlsx)
 * explicitly documenting export scope/filters, preserving literal text &
 * leading zeros, defending against formula injection, and omitting raw private
 * slip storage references and credentials.
 */
export async function generateAdminDataWorkbookBuffer(dateRange: {
  dateFrom?: string;
  dateTo?: string;
}): Promise<{ buffer: Buffer; filename: string }> {
  const loadedAt = new Date().toISOString();
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "The King-Gallery";
  workbook.created = new Date(loadedAt);

  // Share a single catalog lookup across all 4 catalog worksheets to avoid
  // redundant round-trips when generating the full multi-sheet workbook.
  const sharedCatalogPromise = fetchCatalogLookup();
  const tablesData = await Promise.all(
    ADMIN_DATA_TABLE_IDS.map(async (id) => ({
      id,
      rows: await fetchAllRowsForTable(id, dateRange, sharedCatalogPromise)
    }))
  );

  // Explicit Export Scope sheet per PROJECT_SPEC.md Section 6
  const scopeSheet = workbook.addWorksheet("Export Scope", {
    views: [{ state: "frozen", ySplit: 1 }]
  });
  scopeSheet.columns = [
    { header: "Field", key: "field", width: 28, style: { numFmt: "@" } },
    { header: "Value", key: "value", width: 48, style: { numFmt: "@" } }
  ];
  scopeSheet.addRow({
    field: "Generated At (Bangkok)",
    value: formatSpreadsheetBangkokDateTime(loadedAt)
  });
  scopeSheet.addRow({
    field: "Order/Item Date Filter",
    value:
      dateRange.dateFrom || dateRange.dateTo
        ? `${dateRange.dateFrom || "Beginning"} to ${dateRange.dateTo || "Today"} (Asia/Bangkok)`
        : "All historical records"
  });
  scopeSheet.addRow({
    field: "Excluded Sensitive Fields",
    value:
      "Private payment slip refs (slip_file_id), submission keys, request fingerprints, and credentials are never exported."
  });
  for (const entry of tablesData) {
    scopeSheet.addRow({
      field: `${ADMIN_DATA_TABLES[entry.id].label} Rows`,
      value: String(entry.rows.length)
    });
  }
  styleAdminWorksheet(scopeSheet, 2);

  for (const entry of tablesData) {
    const def = ADMIN_DATA_TABLES[entry.id];
    const sheet = workbook.addWorksheet(def.label, {
      views: [{ state: "frozen", xSplit: 1, ySplit: 1 }]
    });

    sheet.columns = def.columns.map((col) => ({
      header: col.label,
      key: col.key,
      width: col.width ?? 18,
      style: {
        numFmt: col.kind === "number" ? "#,##0" : "@",
        font: { name: "Calibri", size: 11 },
        alignment: { vertical: "top", wrapText: true }
      }
    }));

    for (const row of entry.rows) {
      const mapped: Record<string, string | number> = {};
      for (const col of def.columns) {
        const val = row[col.key];
        if (col.kind === "number") {
          mapped[col.key] = typeof val === "number" ? val : "";
        } else if (col.kind === "datetime") {
          mapped[col.key] =
            typeof val === "string" ? formatSpreadsheetBangkokDateTime(val) : "";
        } else if (col.kind === "boolean") {
          mapped[col.key] = val ? "Yes" : "No";
        } else {
          mapped[col.key] = sanitizeSpreadsheetText(
            val === null || val === undefined ? "" : String(val)
          );
        }
      }
      const added = sheet.addRow(mapped);
      added.eachCell((cell, colNumber) => {
        const colDef = def.columns[colNumber - 1];
        if (colDef && colDef.kind !== "number") {
          cell.numFmt = "@";
        }
      });
    }

    styleAdminWorksheet(sheet, def.columns.length);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    filename: `king-gallery-data-${getTodayBangkokFilenameDate()}.xlsx`
  };
}
