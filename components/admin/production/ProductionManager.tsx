"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  RotateCcw,
  X
} from "lucide-react";
import {
  ADMIN_FULFILLMENT_LABELS,
  ADMIN_FULFILLMENT_STATUS_LIST,
  getAdminFulfillmentBadgeClass
} from "@/lib/admin/orders";
import type {
  ProductionFilterOptions,
  ProductionFulfillmentFilter,
  ProductionJerseyRow,
  ProductionListResponse,
  ProductionPaymentScope
} from "@/lib/admin/production";
import { JERSEY_SIZES, type JerseySize } from "@/lib/domain/sizes";

type ProductionManagerProps = {
  initialData: ProductionListResponse;
};

type FilterState = {
  search: string;
  universityId: string;
  collectionId: string;
  productId: string;
  size: "all" | JerseySize;
  paymentScope: ProductionPaymentScope;
  fulfillmentStatus: ProductionFulfillmentFilter;
  dateFrom: string;
  dateTo: string;
  page: number;
  pageSize: number;
};

const INITIAL_FILTERS: FilterState = {
  search: "",
  universityId: "all",
  collectionId: "all",
  productId: "all",
  size: "all",
  paymentScope: "verified_only",
  fulfillmentStatus: "all_active",
  dateFrom: "",
  dateTo: "",
  page: 1,
  pageSize: 50
};

function buildQueryParams(filters: FilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.search.trim()) params.set("search", filters.search.trim());
  if (filters.universityId !== "all") {
    params.set("universityId", filters.universityId);
  }
  if (filters.collectionId !== "all") {
    params.set("collectionId", filters.collectionId);
  }
  if (filters.productId !== "all") params.set("productId", filters.productId);
  if (filters.size !== "all") params.set("size", filters.size);
  params.set("paymentScope", filters.paymentScope);
  params.set("fulfillmentStatus", filters.fulfillmentStatus);
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  params.set("page", String(filters.page));
  params.set("pageSize", String(filters.pageSize));
  return params;
}

export function ProductionManager({ initialData }: ProductionManagerProps) {
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [rows, setRows] = useState<ProductionJerseyRow[]>(initialData.rows);
  const [options, setOptions] = useState<ProductionFilterOptions>(
    initialData.options
  );
  const [totalCount, setTotalCount] = useState(initialData.totalCount);
  const [totalPages, setTotalPages] = useState(initialData.totalPages);
  const [orderCount, setOrderCount] = useState(initialData.orderCount);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "ok" | "bad";
    text: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const fetchRows = useCallback(
    async (nextFilters: FilterState, includeOptions = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      try {
        const params = buildQueryParams(nextFilters);
        if (!includeOptions) {
          params.set("includeOptions", "0");
        }
        const response = await fetch(
          `/api/admin/production?${params.toString()}`,
          { cache: "no-store", signal: controller.signal }
        );
        const payload = (await response.json().catch(() => ({}))) as Partial<
          ProductionListResponse & { message?: string }
        >;

        if (!response.ok || !payload.ok || !Array.isArray(payload.rows)) {
          setNotice({
            tone: "bad",
            text: payload.message || "Unable to load production jerseys."
          });
          return;
        }

        setRows(payload.rows);
        setTotalCount(payload.totalCount ?? 0);
        setTotalPages(payload.totalPages ?? 1);
        setOrderCount(payload.orderCount ?? 0);
        if (includeOptions && payload.options) {
          setOptions(payload.options);
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setNotice({
          tone: "bad",
          text: "Network error while loading production data."
        });
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchInput !== filters.search) {
        const next: FilterState = { ...filters, search: searchInput, page: 1 };
        setFilters(next);
        void fetchRows(next);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput, filters, fetchRows]);

  function applyPatch(patch: Partial<FilterState>) {
    const next: FilterState = {
      ...filters,
      ...patch,
      page: patch.page ?? 1
    };
    setFilters(next);
    void fetchRows(next);
  }

  function resetAll() {
    setSearchInput("");
    setFilters(INITIAL_FILTERS);
    void fetchRows(INITIAL_FILTERS);
  }

  const filteredCollections = useMemo(() => {
    if (filters.universityId === "all") return options.collections;
    return options.collections.filter(
      (c) => c.universityId === filters.universityId
    );
  }, [options.collections, filters.universityId]);

  const filteredProducts = useMemo(() => {
    if (filters.collectionId !== "all") {
      return options.products.filter(
        (p) => p.collectionId === filters.collectionId
      );
    }
    if (filters.universityId !== "all") {
      const colSet = new Set(filteredCollections.map((c) => c.id));
      return options.products.filter((p) => colSet.has(p.collectionId));
    }
    return options.products;
  }, [
    options.products,
    filters.collectionId,
    filters.universityId,
    filteredCollections
  ]);

  async function handleExport() {
    setExporting(true);
    setNotice(null);
    try {
      const params = buildQueryParams(filters);
      const response = await fetch(
        `/api/admin/production/export?${params.toString()}`,
        { cache: "no-store" }
      );
      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        setNotice({
          tone: "bad",
          text: err.message || "Unable to export production spreadsheet."
        });
        return;
      }

      const blob = await response.blob();
      const filename =
        response.headers
          .get("content-disposition")
          ?.match(/filename="([^"]+)"/)?.[1] ?? "king-gallery-production.xlsx";
      const exportedCount = response.headers.get("x-export-row-count");

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      setNotice({
        tone: "ok",
        text: `Exported ${exportedCount ?? totalCount} production jersey rows to ${filename} (no customer PII or payment slips included).`
      });
    } catch {
      setNotice({
        tone: "bad",
        text: "Network error while exporting production workbook."
      });
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">Factory Production Sheet</p>
          <h2 className="display-md">
            {`Production (${totalCount.toLocaleString()} ${totalCount === 1 ? "jersey" : "jerseys"})`}
          </h2>
          <p className="body-sm flush-bottom">
            One row per physical jersey across {orderCount.toLocaleString()}{" "}
            matching {orderCount === 1 ? "order" : "orders"}. Defaults to
            verified, non-cancelled orders. Exports include only Order ID,
            University, Collection, Product, Color, Size, Printed Name, and
            literal Printed Number (no customer contact, address, or payment
            slips).
          </p>
        </div>

        <div className="admin-head-controls">
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            onClick={resetAll}
            disabled={loading}
          >
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            onClick={() => void fetchRows(filters, true)}
            disabled={loading}
          >
            <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{loading ? "Loading…" : "Refresh"}</span>
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-primary"
            disabled={exporting || totalCount === 0}
            onClick={() => void handleExport()}
          >
            <Download size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>
              {exporting
                ? "Exporting…"
                : `Export Excel (${totalCount.toLocaleString()})`}
            </span>
          </button>
        </div>
      </div>

      {notice ? (
        <div
          className={`admin-alert ${
            notice.tone === "ok" ? "admin-alert-ok" : "admin-alert-bad"
          }`}
          role={notice.tone === "bad" ? "alert" : "status"}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="admin-btn admin-btn-ghost admin-btn-icon"
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            <X size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <section className="admin-filter-card" aria-label="Production filters">
        <div className="admin-filter-grid">
          <div className="admin-field">
            <label htmlFor="prod-search" className="admin-label">
              Search
            </label>
            <input
              id="prod-search"
              type="search"
              className="admin-input admin-input-compact"
              placeholder="Order ID, name, number, color…"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="prod-uni" className="admin-label">
              University
            </label>
            <select
              id="prod-uni"
              className="admin-input admin-input-compact admin-select"
              value={filters.universityId}
              onChange={(event) =>
                applyPatch({
                  universityId: event.target.value,
                  collectionId: "all",
                  productId: "all"
                })
              }
            >
              <option value="all">All universities</option>
              {options.universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="prod-col" className="admin-label">
              Collection
            </label>
            <select
              id="prod-col"
              className="admin-input admin-input-compact admin-select"
              value={filters.collectionId}
              onChange={(event) =>
                applyPatch({
                  collectionId: event.target.value,
                  productId: "all"
                })
              }
            >
              <option value="all">All collections</option>
              {filteredCollections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="prod-product" className="admin-label">
              Product
            </label>
            <select
              id="prod-product"
              className="admin-input admin-input-compact admin-select"
              value={filters.productId}
              onChange={(event) =>
                applyPatch({ productId: event.target.value })
              }
            >
              <option value="all">All products</option>
              {filteredProducts.map((p) => (
                <option key={p.productId} value={p.productId}>
                  {`${p.name} (${p.color})`}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="prod-size" className="admin-label">
              Size
            </label>
            <select
              id="prod-size"
              className="admin-input admin-input-compact admin-select"
              value={filters.size}
              onChange={(event) =>
                applyPatch({ size: event.target.value as "all" | JerseySize })
              }
            >
              <option value="all">All sizes</option>
              {JERSEY_SIZES.map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="prod-fulfillment" className="admin-label">
              Order Status
            </label>
            <select
              id="prod-fulfillment"
              className="admin-input admin-input-compact admin-select"
              value={filters.fulfillmentStatus}
              onChange={(event) =>
                applyPatch({
                  fulfillmentStatus: event.target
                    .value as ProductionFulfillmentFilter
                })
              }
            >
              <option value="all_active">Non-cancelled (Default)</option>
              {ADMIN_FULFILLMENT_STATUS_LIST.map((st) => (
                <option key={st} value={st}>
                  {ADMIN_FULFILLMENT_LABELS[st]}
                </option>
              ))}
              <option value="all">Include cancelled</option>
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="prod-payment" className="admin-label">
              Payment Scope
            </label>
            <select
              id="prod-payment"
              className="admin-input admin-input-compact admin-select"
              value={filters.paymentScope}
              onChange={(event) =>
                applyPatch({
                  paymentScope: event.target.value as ProductionPaymentScope
                })
              }
            >
              <option value="verified_only">Verified only (Default)</option>
              <option value="all_non_rejected">
                Verified + Pending / Review
              </option>
              <option value="all">All payment statuses</option>
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="prod-from" className="admin-label">
              Date From (Bangkok)
            </label>
            <input
              id="prod-from"
              type="date"
              className="admin-input admin-input-compact"
              value={filters.dateFrom}
              max={filters.dateTo || undefined}
              onChange={(event) => applyPatch({ dateFrom: event.target.value })}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="prod-to" className="admin-label">
              Date To (Bangkok)
            </label>
            <input
              id="prod-to"
              type="date"
              className="admin-input admin-input-compact"
              value={filters.dateTo}
              min={filters.dateFrom || undefined}
              onChange={(event) => applyPatch({ dateTo: event.target.value })}
            />
          </div>
        </div>
      </section>

      <div
        className="admin-table-wrap"
        role="region"
        aria-label="Production jerseys table"
        tabIndex={0}
      >
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Order ID</th>
              <th scope="col">University</th>
              <th scope="col">Collection</th>
              <th scope="col">Product</th>
              <th scope="col">Color</th>
              <th scope="col">Size</th>
              <th scope="col">Printed Name</th>
              <th scope="col">Printed Number</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="admin-table-empty">
                  {loading
                    ? "Loading production jerseys…"
                    : "No eligible jerseys match the current production filters."}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.itemId}>
                  <td>
                    <Link
                      href={`/admin/orders/${encodeURIComponent(row.orderId)}`}
                      className="admin-mono-pill"
                    >
                      {row.orderId}
                    </Link>
                  </td>
                  <td>{row.universityNameEn}</td>
                  <td>{row.collectionName}</td>
                  <td style={{ fontWeight: 600 }}>{row.productName}</td>
                  <td>{row.color}</td>
                  <td>
                    <span className="admin-badge">{row.size}</span>
                  </td>
                  <td>
                    <span className="admin-mono-pill">{row.printedName}</span>
                  </td>
                  <td>
                    <span className="admin-mono-pill">{row.printedNumber}</span>
                  </td>
                  <td>
                    <span
                      className={getAdminFulfillmentBadgeClass(
                        row.fulfillmentStatus
                      )}
                    >
                      {ADMIN_FULFILLMENT_LABELS[row.fulfillmentStatus]}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="admin-pagination">
        <p className="caption flush-bottom" role="status">
          {`Page ${filters.page} of ${totalPages} · ${totalCount.toLocaleString()} ${totalCount === 1 ? "jersey" : "jerseys"}`}
        </p>

        <div className="uni-actions-row">
          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-icon"
            aria-label="Previous page"
            disabled={loading || filters.page <= 1}
            onClick={() => applyPatch({ page: filters.page - 1 })}
          >
            <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-icon"
            aria-label="Next page"
            disabled={loading || filters.page >= totalPages}
            onClick={() => applyPatch({ page: filters.page + 1 })}
          >
            <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );
}
