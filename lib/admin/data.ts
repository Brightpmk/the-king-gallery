export const ADMIN_DATA_TABLE_IDS = [
  "orders",
  "order_items",
  "universities",
  "collections",
  "products",
  "pickup_points"
] as const;

export type AdminDataTableId = (typeof ADMIN_DATA_TABLE_IDS)[number];

export type AdminDataColumn = {
  key: string;
  label: string;
  kind: "text" | "number" | "datetime" | "boolean";
  width?: number;
};

export type AdminDataTableDefinition = {
  id: AdminDataTableId;
  label: string;
  supportsDateRange: boolean;
  columns: readonly AdminDataColumn[];
};

export const ADMIN_DATA_TABLES: Record<
  AdminDataTableId,
  AdminDataTableDefinition
> = {
  orders: {
    id: "orders",
    label: "Orders",
    supportsDateRange: true,
    columns: [
      { key: "order_id", label: "Order ID", kind: "text", width: 22 },
      { key: "created_at", label: "Placed At (Bangkok)", kind: "datetime", width: 20 },
      { key: "transfer_at", label: "Transfer At (Bangkok)", kind: "datetime", width: 20 },
      { key: "university_name_en", label: "University", kind: "text", width: 20 },
      { key: "full_name", label: "Customer Name", kind: "text", width: 22 },
      { key: "phone", label: "Phone", kind: "text", width: 16 },
      { key: "instagram", label: "Instagram", kind: "text", width: 16 },
      { key: "delivery_method", label: "Delivery", kind: "text", width: 12 },
      { key: "shipping_address", label: "Shipping Address", kind: "text", width: 32 },
      { key: "pickup_point_label", label: "Pickup Point", kind: "text", width: 22 },
      { key: "item_count", label: "Jerseys", kind: "number", width: 10 },
      { key: "merchandise_subtotal_thb", label: "Gross Merch (THB)", kind: "number", width: 16 },
      { key: "discount_thb", label: "Discount (THB)", kind: "number", width: 14 },
      { key: "net_merchandise_thb", label: "Net Merch (THB)", kind: "number", width: 16 },
      { key: "shipping_fee_thb", label: "Shipping (THB)", kind: "number", width: 14 },
      { key: "total_thb", label: "Total (THB)", kind: "number", width: 14 },
      { key: "payment_status", label: "Payment Status", kind: "text", width: 16 },
      { key: "fulfillment_status", label: "Fulfillment Status", kind: "text", width: 18 },
      { key: "shipping_provider", label: "Carrier", kind: "text", width: 18 },
      { key: "tracking_number", label: "Tracking No.", kind: "text", width: 22 },
      { key: "staff_notes", label: "Staff Notes", kind: "text", width: 28 }
    ]
  },
  order_items: {
    id: "order_items",
    label: "Order Items",
    supportsDateRange: true,
    columns: [
      { key: "item_id", label: "Item ID", kind: "text", width: 26 },
      { key: "order_id", label: "Order ID", kind: "text", width: 22 },
      { key: "sequence_number", label: "Seq", kind: "number", width: 8 },
      { key: "created_at", label: "Created At (Bangkok)", kind: "datetime", width: 20 },
      { key: "university_name_en", label: "University", kind: "text", width: 20 },
      { key: "collection_name", label: "Collection", kind: "text", width: 22 },
      { key: "product_id", label: "Product ID", kind: "text", width: 18 },
      { key: "product_name", label: "Product", kind: "text", width: 22 },
      { key: "color", label: "Color", kind: "text", width: 16 },
      { key: "size", label: "Size", kind: "text", width: 10 },
      { key: "printed_name", label: "Printed Name", kind: "text", width: 18 },
      { key: "printed_number", label: "Printed Number", kind: "text", width: 16 },
      { key: "base_price_thb", label: "Base (THB)", kind: "number", width: 12 },
      { key: "size_surcharge_thb", label: "Surcharge (THB)", kind: "number", width: 14 },
      { key: "unit_price_thb", label: "Unit (THB)", kind: "number", width: 12 },
      { key: "line_total_thb", label: "Line Total (THB)", kind: "number", width: 14 }
    ]
  },
  universities: {
    id: "universities",
    label: "Universities",
    supportsDateRange: false,
    columns: [
      { key: "slug", label: "Slug", kind: "text", width: 18 },
      { key: "name_en", label: "Name (EN)", kind: "text", width: 24 },
      { key: "name_th", label: "Name (TH)", kind: "text", width: 32 },
      { key: "active", label: "Active", kind: "boolean", width: 10 },
      { key: "sort_order", label: "Sort", kind: "number", width: 8 }
    ]
  },
  collections: {
    id: "collections",
    label: "Collections",
    supportsDateRange: false,
    columns: [
      { key: "university_name_en", label: "University", kind: "text", width: 20 },
      { key: "slug", label: "Slug", kind: "text", width: 22 },
      { key: "name", label: "Collection Name", kind: "text", width: 24 },
      { key: "active", label: "Open", kind: "boolean", width: 10 },
      { key: "show_when_closed", label: "Show When Closed", kind: "boolean", width: 16 },
      { key: "default_price_thb", label: "Default Price (THB)", kind: "number", width: 18 },
      { key: "sort_order", label: "Sort", kind: "number", width: 8 }
    ]
  },
  products: {
    id: "products",
    label: "Products",
    supportsDateRange: false,
    columns: [
      { key: "product_id", label: "Product ID", kind: "text", width: 20 },
      { key: "collection_name", label: "Collection", kind: "text", width: 22 },
      { key: "name", label: "Product Name", kind: "text", width: 24 },
      { key: "color", label: "Color", kind: "text", width: 18 },
      { key: "base_price_thb", label: "Base Price (THB)", kind: "number", width: 16 },
      { key: "available_sizes", label: "Available Sizes", kind: "text", width: 26 },
      { key: "active", label: "Active", kind: "boolean", width: 10 },
      { key: "sort_order", label: "Sort", kind: "number", width: 8 }
    ]
  },
  pickup_points: {
    id: "pickup_points",
    label: "Pickup Points",
    supportsDateRange: false,
    columns: [
      { key: "university_name_en", label: "University", kind: "text", width: 20 },
      { key: "label", label: "Pickup Label", kind: "text", width: 24 },
      { key: "location_instructions", label: "Location / Instructions", kind: "text", width: 34 },
      { key: "active", label: "Active", kind: "boolean", width: 10 },
      { key: "sort_order", label: "Sort", kind: "number", width: 8 }
    ]
  }
};

export type AdminDataRow = Record<string, string | number | boolean | null>;

export type AdminDataPageResponse = {
  ok: true;
  loadedAt: string;
  table: AdminDataTableId;
  rows: AdminDataRow[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  counts: Record<AdminDataTableId, number>;
};

export function isAdminDataTableId(value: unknown): value is AdminDataTableId {
  return (
    typeof value === "string" &&
    (ADMIN_DATA_TABLE_IDS as readonly string[]).includes(value)
  );
}
