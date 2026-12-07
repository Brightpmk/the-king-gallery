"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, RefreshCw, RotateCcw, X } from "lucide-react";
import {
  ADMIN_FULFILLMENT_LABELS,
  ADMIN_PAYMENT_LABELS,
  getAdminFulfillmentBadgeClass,
  getAdminPaymentBadgeClass
} from "@/lib/admin/orders";
import type {
  SalesPaymentScope,
  SalesSummaryResponse
} from "@/lib/admin/sales";
import { formatBangkokDateTime } from "@/lib/domain/orders";
import { JERSEY_SIZES, type JerseySize } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";

type SalesSummaryManagerProps = {
  initialData: SalesSummaryResponse;
};

type FilterState = {
  universityId: string;
  collectionId: string;
  productId: string;
  size: "all" | JerseySize;
  paymentScope: SalesPaymentScope;
  includeCancelled: boolean;
  dateFrom: string;
  dateTo: string;
};

const INITIAL_FILTERS: FilterState = {
  universityId: "all",
  collectionId: "all",
  productId: "all",
  size: "all",
  paymentScope: "verified_only",
  includeCancelled: false,
  dateFrom: "",
  dateTo: ""
};

function buildSalesParams(filters: FilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.universityId !== "all") {
    params.set("universityId", filters.universityId);
  }
  if (filters.collectionId !== "all") {
    params.set("collectionId", filters.collectionId);
  }
  if (filters.productId !== "all") params.set("productId", filters.productId);
  if (filters.size !== "all") params.set("size", filters.size);
  params.set("paymentScope", filters.paymentScope);
  if (filters.includeCancelled) params.set("includeCancelled", "true");
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  return params;
}

export function SalesSummaryManager({ initialData }: SalesSummaryManagerProps) {
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [data, setData] = useState<SalesSummaryResponse>(initialData);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "ok" | "bad";
    text: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const loadSummary = useCallback(
    async (nextFilters: FilterState, includeOptions = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      try {
        const params = buildSalesParams(nextFilters);
        if (!includeOptions) {
          params.set("includeOptions", "0");
        }
        const response = await fetch(`/api/admin/sales?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal
        });
        const payload = (await response.json().catch(() => ({}))) as Partial<
          SalesSummaryResponse & { message?: string }
        >;
        if (!response.ok || !payload.ok || !payload.totals) {
          setNotice({
            tone: "bad",
            text: payload.message || "Unable to load sales summary."
          });
          return;
        }
        setData((prev) => ({
          ...(payload as SalesSummaryResponse),
          options: includeOptions
            ? (payload.options ?? prev.options)
            : prev.options
        }));
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setNotice({
          tone: "bad",
          text: "Network error while loading sales summary."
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

  function applyPatch(patch: Partial<FilterState>) {
    const next: FilterState = { ...filters, ...patch };
    setFilters(next);
    void loadSummary(next);
  }

  function resetAll() {
    setFilters(INITIAL_FILTERS);
    void loadSummary(INITIAL_FILTERS);
  }

  const filteredCollections = useMemo(() => {
    if (filters.universityId === "all") return data.options.collections;
    return data.options.collections.filter(
      (c) => c.universityId === filters.universityId
    );
  }, [data.options.collections, filters.universityId]);

  const filteredProducts = useMemo(() => {
    if (filters.collectionId !== "all") {
      return data.options.products.filter(
        (p) => p.collectionId === filters.collectionId
      );
    }
    if (filters.universityId !== "all") {
      const colIds = new Set(filteredCollections.map((c) => c.id));
      return data.options.products.filter((p) => colIds.has(p.collectionId));
    }
    return data.options.products;
  }, [
    data.options.products,
    filters.collectionId,
    filters.universityId,
    filteredCollections
  ]);

  async function handleExport() {
    setExporting(true);
    setNotice(null);
    try {
      const params = buildSalesParams(filters);
      const response = await fetch(
        `/api/admin/sales/export?${params.toString()}`,
        { cache: "no-store" }
      );
      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        setNotice({
          tone: "bad",
          text: err.message || "Unable to export sales summary workbook."
        });
        return;
      }

      const blob = await response.blob();
      const filename =
        response.headers
          .get("content-disposition")
          ?.match(/filename="([^"]+)"/)?.[1] ??
        "king-gallery-sales-summary.xlsx";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice({ tone: "ok", text: `Exported sales summary to ${filename}.` });
    } catch {
      setNotice({
        tone: "bad",
        text: "Network error while exporting sales summary."
      });
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">Revenue &amp; Unit Reporting</p>
          <h2 className="display-md">Sales Summary</h2>
          <p className="body-sm flush-bottom">
            {`${data.scopeDescription}. Uses immutable order & item snapshots so historical/deleted catalog items remain intact.`}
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
            onClick={() => void loadSummary(filters, true)}
            disabled={loading}
          >
            <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{loading ? "Loading…" : "Refresh"}</span>
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-primary"
            disabled={exporting}
            onClick={() => void handleExport()}
          >
            <Download size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{exporting ? "Exporting…" : "Export Excel"}</span>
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

      {/* Filter Card */}
      <section className="admin-filter-card" aria-label="Sales summary filters">
        <div className="admin-filter-grid">
          <div className="admin-field">
            <label htmlFor="sales-payment" className="admin-label">
              Payment Scope
            </label>
            <select
              id="sales-payment"
              className="admin-input admin-input-compact admin-select"
              value={filters.paymentScope}
              onChange={(event) =>
                applyPatch({
                  paymentScope: event.target.value as SalesPaymentScope
                })
              }
            >
              <option value="verified_only">Verified only (Default)</option>
              <option value="verified_and_pending">
                Verified + Pending / Review
              </option>
              <option value="all">All payment statuses</option>
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="sales-uni" className="admin-label">
              University
            </label>
            <select
              id="sales-uni"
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
              {data.options.universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="sales-col" className="admin-label">
              Collection
            </label>
            <select
              id="sales-col"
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
            <label htmlFor="sales-prod" className="admin-label">
              Product
            </label>
            <select
              id="sales-prod"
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
            <label htmlFor="sales-size" className="admin-label">
              Size
            </label>
            <select
              id="sales-size"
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
            <label htmlFor="sales-from" className="admin-label">
              Date From (Bangkok)
            </label>
            <input
              id="sales-from"
              type="date"
              className="admin-input admin-input-compact"
              value={filters.dateFrom}
              max={filters.dateTo || undefined}
              onChange={(event) => applyPatch({ dateFrom: event.target.value })}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="sales-to" className="admin-label">
              Date To (Bangkok)
            </label>
            <input
              id="sales-to"
              type="date"
              className="admin-input admin-input-compact"
              value={filters.dateTo}
              min={filters.dateFrom || undefined}
              onChange={(event) => applyPatch({ dateTo: event.target.value })}
            />
          </div>

          <div className="admin-field" style={{ justifyContent: "end" }}>
            <label className="admin-checkbox-row">
              <input
                type="checkbox"
                className="admin-checkbox"
                checked={filters.includeCancelled}
                onChange={(event) =>
                  applyPatch({ includeCancelled: event.target.checked })
                }
              />
              <span className="admin-label">Include cancelled orders</span>
            </label>
          </div>
        </div>
      </section>

      {/* Clear separation of Verified vs Pending vs Rejected vs Cancelled */}
      <section
        className="settings-preview-strip"
        aria-label="Date window status separation"
      >
        <span>
          <strong>Verified Active:</strong>{" "}
          {`${data.statusOverview.verifiedActiveOrders} orders (${data.statusOverview.verifiedActiveJerseys} jerseys · ${formatThb(data.statusOverview.verifiedGrandTotalThb)})`}
        </span>
        <span>
          <strong>Pending / Review:</strong>{" "}
          {`${data.statusOverview.pendingReviewOrders} orders (${formatThb(data.statusOverview.pendingReviewTotalThb)})`}
        </span>
        <span>
          <strong>Rejected:</strong> {data.statusOverview.rejectedOrders}
        </span>
        <span>
          <strong>Cancelled:</strong> {data.statusOverview.cancelledOrders}
        </span>
      </section>

      {/* Primary KPI Strip */}
      <section className="admin-stats-grid-4" aria-label="Filtered totals">
        <article className="admin-card">
          <p className="eyebrow">Orders / Jerseys</p>
          <p className="admin-stat-value">
            {`${data.totals.orderCount.toLocaleString()} / ${data.totals.jerseyCount.toLocaleString()}`}
          </p>
          <p className="caption flush-bottom">
            Distinct matching orders &amp; physical jerseys (no double-counting).
          </p>
        </article>

        <article className="admin-card">
          <p className="eyebrow">Merchandise Gross</p>
          <p className="admin-stat-value">
            {formatThb(data.totals.merchandiseGrossThb)}
          </p>
          <p className="caption flush-bottom">
            {`Discounts: -${formatThb(data.totals.discountThb)}`}
          </p>
        </article>

        <article className="admin-card">
          <p className="eyebrow">Net Merchandise</p>
          <p className="admin-stat-value">
            {formatThb(data.totals.netMerchandiseThb)}
          </p>
          <p className="caption flush-bottom">
            Order-level merchandise subtotal minus order discounts.
          </p>
        </article>

        <article className="admin-card">
          <p className="eyebrow">Grand Total</p>
          <p className="admin-stat-value">
            {formatThb(data.totals.grandTotalThb)}
          </p>
          <p className="caption flush-bottom">
            {`Includes ${formatThb(data.totals.shippingFeeThb)} shipping fees.`}
          </p>
        </article>
      </section>

      {data.hasItemLevelSubfilter ? (
        <div className="admin-alert admin-alert-warn" role="note">
          <span>
            Collection, product, or size sub-filters are active: Jersey Count
            and Gross Merchandise reflect matching items, while Order Count,
            Discounts, Net Merchandise, Shipping, and Grand Total reflect the
            distinct orders containing those items (never duplicated per item).
          </span>
        </div>
      ) : null}

      {/* Payment & Fulfillment Breakdown Side by Side */}
      <div className="admin-form-grid-2">
        <section className="admin-card" aria-label="By payment status">
          <h3 className="settings-section-title">By Payment Status</h3>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Status</th>
                  <th scope="col" className="admin-table-num">
                    Orders
                  </th>
                  <th scope="col" className="admin-table-num">
                    Jerseys
                  </th>
                  <th scope="col" className="admin-table-num">
                    Grand Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.byPaymentStatus.map((row) => (
                  <tr key={row.status}>
                    <td>
                      <span className={getAdminPaymentBadgeClass(row.status)}>
                        {ADMIN_PAYMENT_LABELS[row.status]}
                      </span>
                    </td>
                    <td className="admin-table-num">{row.orderCount}</td>
                    <td className="admin-table-num">{row.jerseyCount}</td>
                    <td className="admin-table-num">
                      {formatThb(row.grandTotalThb)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-card" aria-label="By fulfillment status">
          <h3 className="settings-section-title">By Fulfillment Status</h3>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Status</th>
                  <th scope="col" className="admin-table-num">
                    Orders
                  </th>
                  <th scope="col" className="admin-table-num">
                    Jerseys
                  </th>
                  <th scope="col" className="admin-table-num">
                    Grand Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.byFulfillmentStatus.map((row) => (
                  <tr key={row.status}>
                    <td>
                      <span
                        className={getAdminFulfillmentBadgeClass(row.status)}
                      >
                        {ADMIN_FULFILLMENT_LABELS[row.status]}
                      </span>
                    </td>
                    <td className="admin-table-num">{row.orderCount}</td>
                    <td className="admin-table-num">{row.jerseyCount}</td>
                    <td className="admin-table-num">
                      {formatThb(row.grandTotalThb)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* By University */}
      <section className="admin-card" aria-label="By university">
        <div>
          <p className="eyebrow">Order-Level Revenue Breakdown</p>
          <h3 className="settings-section-title">By University</h3>
        </div>
        <div className="admin-table-wrap" tabIndex={0}>
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">University</th>
                <th scope="col" className="admin-table-num">
                  Orders
                </th>
                <th scope="col" className="admin-table-num">
                  Jerseys
                </th>
                <th scope="col" className="admin-table-num">
                  Gross Merch
                </th>
                <th scope="col" className="admin-table-num">
                  Discount
                </th>
                <th scope="col" className="admin-table-num">
                  Net Merch
                </th>
                <th scope="col" className="admin-table-num">
                  Shipping
                </th>
                <th scope="col" className="admin-table-num">
                  Grand Total
                </th>
              </tr>
            </thead>
            <tbody>
              {data.byUniversity.length === 0 ? (
                <tr>
                  <td colSpan={8} className="admin-table-empty">
                    No matching orders for these filters.
                  </td>
                </tr>
              ) : (
                data.byUniversity.map((row) => (
                  <tr key={row.universityId}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {row.universityNameEn}
                      </div>
                      <div className="caption">{row.universityNameTh}</div>
                    </td>
                    <td className="admin-table-num">{row.orderCount}</td>
                    <td className="admin-table-num">{row.jerseyCount}</td>
                    <td className="admin-table-num">
                      {formatThb(row.merchandiseGrossThb)}
                    </td>
                    <td className="admin-table-num">
                      {row.discountThb > 0
                        ? `-${formatThb(row.discountThb)}`
                        : formatThb(0)}
                    </td>
                    <td className="admin-table-num">
                      {formatThb(row.netMerchandiseThb)}
                    </td>
                    <td className="admin-table-num">
                      {formatThb(row.shippingFeeThb)}
                    </td>
                    <td className="admin-table-num" style={{ fontWeight: 700 }}>
                      {formatThb(row.grandTotalThb)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* By Collection */}
      <section className="admin-card" aria-label="By collection">
        <div>
          <p className="eyebrow">Gross Merchandise (Item Snapshots)</p>
          <h3 className="settings-section-title">By Collection</h3>
        </div>
        <div className="admin-table-wrap" tabIndex={0}>
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">University</th>
                <th scope="col">Collection</th>
                <th scope="col" className="admin-table-num">
                  Orders
                </th>
                <th scope="col" className="admin-table-num">
                  Jerseys
                </th>
                <th scope="col" className="admin-table-num">
                  Gross Merch
                </th>
              </tr>
            </thead>
            <tbody>
              {data.byCollection.length === 0 ? (
                <tr>
                  <td colSpan={5} className="admin-table-empty">
                    No matching collections for these filters.
                  </td>
                </tr>
              ) : (
                data.byCollection.map((row) => (
                  <tr key={row.collectionId}>
                    <td>{row.universityNameEn}</td>
                    <td style={{ fontWeight: 600 }}>{row.collectionName}</td>
                    <td className="admin-table-num">{row.orderCount}</td>
                    <td className="admin-table-num">{row.jerseyCount}</td>
                    <td className="admin-table-num" style={{ fontWeight: 700 }}>
                      {formatThb(row.merchandiseGrossThb)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* By Product & Size Matrix (XS–10XL) */}
      <section className="admin-card" aria-label="By product and size">
        <div>
          <p className="eyebrow">Gross Merchandise &amp; Size Matrix (XS–10XL)</p>
          <h3 className="settings-section-title">By Product &amp; Size</h3>
        </div>
        <div className="admin-table-wrap" tabIndex={0}>
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Product</th>
                {JERSEY_SIZES.map((sz) => (
                  <th key={sz} scope="col" className="admin-table-num">
                    {sz}
                  </th>
                ))}
                <th scope="col" className="admin-table-num">
                  Units
                </th>
                <th scope="col" className="admin-table-num">
                  Gross Merch
                </th>
              </tr>
            </thead>
            <tbody>
              {data.byProduct.length === 0 ? (
                <tr>
                  <td
                    colSpan={3 + JERSEY_SIZES.length}
                    className="admin-table-empty"
                  >
                    No matching products for these filters.
                  </td>
                </tr>
              ) : (
                <>
                  {data.byProduct.map((row) => (
                    <tr key={`${row.collectionId}:${row.productId}`}>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {`${row.productName} (${row.color})`}
                        </div>
                        <div className="caption">
                          {`${row.universityNameEn} · ${row.collectionName} · ${row.productId}`}
                        </div>
                      </td>
                      {JERSEY_SIZES.map((sz) => (
                        <td
                          key={sz}
                          className="admin-table-num"
                          style={{
                            color:
                              row.sizeQuantities[sz] === 0
                                ? "var(--ink-3)"
                                : "var(--ink)"
                          }}
                        >
                          {row.sizeQuantities[sz]}
                        </td>
                      ))}
                      <td className="admin-table-num" style={{ fontWeight: 700 }}>
                        {row.jerseyCount}
                      </td>
                      <td className="admin-table-num" style={{ fontWeight: 700 }}>
                        {formatThb(row.merchandiseGrossThb)}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td style={{ fontWeight: 700 }}>Total All Sizes</td>
                    {JERSEY_SIZES.map((sz) => (
                      <td
                        key={`tot-${sz}`}
                        className="admin-table-num"
                        style={{ fontWeight: 700 }}
                      >
                        {data.bySize[sz]}
                      </td>
                    ))}
                    <td className="admin-table-num" style={{ fontWeight: 700 }}>
                      {data.totals.jerseyCount}
                    </td>
                    <td className="admin-table-num" style={{ fontWeight: 700 }}>
                      {formatThb(data.totals.merchandiseGrossThb)}
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="caption flush-bottom">
        {`Updated ${formatBangkokDateTime(data.loadedAt)} (Bangkok)`}
      </p>
    </>
  );
}
