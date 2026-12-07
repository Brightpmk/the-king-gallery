"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X
} from "lucide-react";
import { OrderBulkStatusDialog } from "@/components/admin/orders/OrderBulkStatusDialog";
import { OrderDeleteDialog } from "@/components/admin/orders/OrderDeleteDialog";
import {
  ADMIN_FULFILLMENT_LABELS,
  ADMIN_FULFILLMENT_STATUS_LIST,
  ADMIN_PAYMENT_LABELS,
  ADMIN_PAYMENT_STATUS_LIST,
  getAdminFulfillmentBadgeClass,
  getAdminPaymentBadgeClass,
  type AdminOrderListItem,
  type AdminOrderListResponse,
  type AdminOrderSort,
  type AdminOrderUniversityOption
} from "@/lib/admin/orders";
import {
  formatBangkokDateTime,
  type FulfillmentStatus,
  type PaymentStatus
} from "@/lib/domain/orders";
import type { DeliveryMethod } from "@/lib/domain/pricing";
import { formatThb } from "@/lib/format";

type OrderListManagerProps = {
  initialData: AdminOrderListResponse;
};

type FilterState = {
  search: string;
  paymentStatus: "all" | PaymentStatus;
  fulfillmentStatus: "all" | FulfillmentStatus;
  deliveryMethod: "all" | DeliveryMethod;
  universityId: string;
  dateFrom: string;
  dateTo: string;
  sort: AdminOrderSort;
  page: number;
  pageSize: number;
};

const INITIAL_FILTERS: FilterState = {
  search: "",
  paymentStatus: "all",
  fulfillmentStatus: "all",
  deliveryMethod: "all",
  universityId: "all",
  dateFrom: "",
  dateTo: "",
  sort: "created_desc",
  page: 1,
  pageSize: 20
};

export function OrderListManager({ initialData }: OrderListManagerProps) {
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [orders, setOrders] = useState<AdminOrderListItem[]>(
    initialData.orders
  );
  const [universities, setUniversities] = useState<AdminOrderUniversityOption[]>(
    initialData.universities
  );
  const [totalCount, setTotalCount] = useState(initialData.totalCount);
  const [totalPages, setTotalPages] = useState(initialData.totalPages);
  const [loading, setLoading] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminOrderListItem | null>(
    null
  );
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: "ok" | "bad" | "warn";
    text: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const fetchOrders = useCallback(
    async (nextFilters: FilterState, includeUniversities = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (nextFilters.search.trim()) {
          params.set("search", nextFilters.search.trim());
        }
        if (nextFilters.paymentStatus !== "all") {
          params.set("paymentStatus", nextFilters.paymentStatus);
        }
        if (nextFilters.fulfillmentStatus !== "all") {
          params.set("fulfillmentStatus", nextFilters.fulfillmentStatus);
        }
        if (nextFilters.deliveryMethod !== "all") {
          params.set("deliveryMethod", nextFilters.deliveryMethod);
        }
        if (nextFilters.universityId !== "all") {
          params.set("universityId", nextFilters.universityId);
        }
        if (nextFilters.dateFrom) params.set("dateFrom", nextFilters.dateFrom);
        if (nextFilters.dateTo) params.set("dateTo", nextFilters.dateTo);
        params.set("sort", nextFilters.sort);
        params.set("page", String(nextFilters.page));
        params.set("pageSize", String(nextFilters.pageSize));
        if (!includeUniversities) {
          params.set("includeUniversities", "0");
        }

        const response = await fetch(`/api/admin/orders?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal
        });
        const payload = (await response.json().catch(() => ({}))) as Partial<
          AdminOrderListResponse & { message?: string }
        >;

        if (!response.ok || !payload.ok || !Array.isArray(payload.orders)) {
          setNotice({
            tone: "bad",
            text: payload.message || "Unable to load orders list."
          });
          return;
        }

        setOrders(payload.orders);
        setTotalCount(payload.totalCount ?? 0);
        setTotalPages(payload.totalPages ?? 1);
        if (
          includeUniversities &&
          Array.isArray(payload.universities) &&
          payload.universities.length > 0
        ) {
          setUniversities(payload.universities);
        }
        setSelectedOrderIds([]);
        setConfirmCancelId(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setNotice({
          tone: "bad",
          text: "Network error while loading orders."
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

  // Debounce free-text search slightly while syncing with filters.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchInput !== filters.search) {
        const next: FilterState = { ...filters, search: searchInput, page: 1 };
        setFilters(next);
        void fetchOrders(next);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput, filters, fetchOrders]);

  function applyFilterPatch(patch: Partial<FilterState>) {
    const next: FilterState = {
      ...filters,
      ...patch,
      page: patch.page ?? 1
    };
    setFilters(next);
    void fetchOrders(next);
  }

  function resetAllFilters() {
    setSearchInput("");
    setFilters(INITIAL_FILTERS);
    void fetchOrders(INITIAL_FILTERS);
  }

  const selectedSet = useMemo(
    () => new Set(selectedOrderIds),
    [selectedOrderIds]
  );

  const selectedOrders = useMemo(
    () => orders.filter((o) => selectedSet.has(o.orderId)),
    [orders, selectedSet]
  );

  const allSelectedOnPage =
    orders.length > 0 && selectedOrders.length === orders.length;

  function toggleSelectAll() {
    if (allSelectedOnPage) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(orders.map((o) => o.orderId));
    }
  }

  function toggleOrderSelection(orderId: string) {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId)
        ? prev.filter((id) => id !== orderId)
        : [...prev, orderId]
    );
  }

  async function handleQuickCancel(order: AdminOrderListItem) {
    setCancellingId(order.orderId);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.orderId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fulfillmentStatus: "cancelled" })
        }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        order?: AdminOrderListItem;
        message?: string;
      };
      if (!response.ok || !payload.ok) {
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to cancel order."
        });
        return;
      }

      setConfirmCancelId(null);
      if (
        filters.fulfillmentStatus !== "all" &&
        filters.fulfillmentStatus !== "cancelled"
      ) {
        setOrders((prev) => prev.filter((o) => o.orderId !== order.orderId));
        setTotalCount((prev) => Math.max(0, prev - 1));
      } else if (payload.order) {
        setOrders((prev) =>
          prev.map((o) =>
            o.orderId === order.orderId ? { ...o, ...payload.order } : o
          )
        );
      } else {
        await fetchOrders(filters, false);
      }
      setNotice({
        tone: "ok",
        text: `Cancelled order ${order.orderId}. Historical snapshot preserved.`
      });
    } catch {
      setNotice({ tone: "bad", text: "Network error while cancelling order." });
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">Order Operations</p>
          <h2 className="display-md">{`Orders (${totalCount})`}</h2>
          <p className="body-sm flush-bottom">
            Verify payment slips, advance fulfillment status, enter carrier
            tracking, cancel, or permanently remove orders. Dates use Bangkok
            time.
          </p>
        </div>

        <div className="admin-head-controls">
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            onClick={resetAllFilters}
            disabled={loading}
          >
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            onClick={() => void fetchOrders(filters, true)}
            disabled={loading}
          >
            <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{loading ? "Loading…" : "Refresh"}</span>
          </button>
        </div>
      </div>

      {notice ? (
        <div
          className={`admin-alert ${
            notice.tone === "ok"
              ? "admin-alert-ok"
              : notice.tone === "warn"
                ? "admin-alert-warn"
                : "admin-alert-bad"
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

      <section className="admin-filter-card" aria-label="Filter orders">
        <div className="admin-filter-grid">
          <div className="admin-field">
            <label htmlFor="orders-search" className="admin-label">
              Search
            </label>
            <input
              id="orders-search"
              type="search"
              className="admin-input admin-input-compact"
              placeholder="Order ID, name, phone, tracking…"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="orders-payment" className="admin-label">
              Payment Status
            </label>
            <select
              id="orders-payment"
              className="admin-input admin-input-compact admin-select"
              value={filters.paymentStatus}
              onChange={(event) =>
                applyFilterPatch({
                  paymentStatus: event.target.value as "all" | PaymentStatus
                })
              }
            >
              <option value="all">All payment statuses</option>
              {ADMIN_PAYMENT_STATUS_LIST.map((status) => (
                <option key={status} value={status}>
                  {ADMIN_PAYMENT_LABELS[status]}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="orders-fulfillment" className="admin-label">
              Fulfillment Status
            </label>
            <select
              id="orders-fulfillment"
              className="admin-input admin-input-compact admin-select"
              value={filters.fulfillmentStatus}
              onChange={(event) =>
                applyFilterPatch({
                  fulfillmentStatus: event.target.value as
                    | "all"
                    | FulfillmentStatus
                })
              }
            >
              <option value="all">All fulfillment statuses</option>
              {ADMIN_FULFILLMENT_STATUS_LIST.map((status) => (
                <option key={status} value={status}>
                  {ADMIN_FULFILLMENT_LABELS[status]}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="orders-university" className="admin-label">
              University
            </label>
            <select
              id="orders-university"
              className="admin-input admin-input-compact admin-select"
              value={filters.universityId}
              onChange={(event) =>
                applyFilterPatch({ universityId: event.target.value })
              }
            >
              <option value="all">All universities</option>
              {universities.map((uni) => (
                <option key={uni.id} value={uni.id}>
                  {uni.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="orders-delivery" className="admin-label">
              Delivery Method
            </label>
            <select
              id="orders-delivery"
              className="admin-input admin-input-compact admin-select"
              value={filters.deliveryMethod}
              onChange={(event) =>
                applyFilterPatch({
                  deliveryMethod: event.target.value as "all" | DeliveryMethod
                })
              }
            >
              <option value="all">Shipping &amp; Pickup</option>
              <option value="shipping">Shipping</option>
              <option value="pickup">Pickup</option>
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="orders-from" className="admin-label">
              Date From (Bangkok)
            </label>
            <input
              id="orders-from"
              type="date"
              className="admin-input admin-input-compact"
              value={filters.dateFrom}
              max={filters.dateTo || undefined}
              onChange={(event) =>
                applyFilterPatch({ dateFrom: event.target.value })
              }
            />
          </div>

          <div className="admin-field">
            <label htmlFor="orders-to" className="admin-label">
              Date To (Bangkok)
            </label>
            <input
              id="orders-to"
              type="date"
              className="admin-input admin-input-compact"
              value={filters.dateTo}
              min={filters.dateFrom || undefined}
              onChange={(event) =>
                applyFilterPatch({ dateTo: event.target.value })
              }
            />
          </div>

          <div className="admin-field">
            <label htmlFor="orders-sort" className="admin-label">
              Sort By
            </label>
            <select
              id="orders-sort"
              className="admin-input admin-input-compact admin-select"
              value={filters.sort}
              onChange={(event) =>
                applyFilterPatch({ sort: event.target.value as AdminOrderSort })
              }
            >
              <option value="created_desc">Newest first</option>
              <option value="created_asc">Oldest first</option>
              <option value="total_desc">Highest total</option>
              <option value="total_asc">Lowest total</option>
            </select>
          </div>
        </div>
      </section>

      {orders.length > 0 ? (
        <div className="bulk-toolbar" aria-label="Bulk order actions">
          <label className="admin-checkbox-row bulk-select-all">
            <input
              type="checkbox"
              className="admin-checkbox"
              checked={allSelectedOnPage}
              onChange={toggleSelectAll}
            />
            <span>
              {selectedOrders.length > 0
                ? `${selectedOrders.length} selected on this page`
                : "Select all on this page"}
            </span>
          </label>

          <div className="uni-actions-row">
            <button
              type="button"
              className="admin-btn admin-btn-sm admin-btn-primary"
              disabled={selectedOrders.length === 0}
              onClick={() => setBulkOpen(true)}
            >
              <SlidersHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>
                {selectedOrders.length > 0
                  ? `Bulk Update Status (${selectedOrders.length})`
                  : "Bulk Update Status"}
              </span>
            </button>
            {selectedOrders.length > 0 ? (
              <button
                type="button"
                className="admin-btn admin-btn-sm admin-btn-ghost"
                onClick={() => setSelectedOrderIds([])}
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div
        className="admin-table-wrap"
        role="region"
        aria-label="Orders table"
        tabIndex={0}
      >
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col" style={{ width: "42px" }}>
                <span className="sr-only">Select</span>
              </th>
              <th scope="col">Order</th>
              <th scope="col">Customer</th>
              <th scope="col">Campus &amp; Delivery</th>
              <th scope="col">Payment</th>
              <th scope="col">Fulfillment</th>
              <th scope="col" className="admin-table-num">
                Total
              </th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <td colSpan={8} className="admin-table-empty">
                  {loading
                    ? "Loading orders…"
                    : "No orders match the current filters."}
                </td>
              </tr>
            ) : (
              orders.map((order) => {
                const isSelected = selectedSet.has(order.orderId);
                const isConfirmingCancel = confirmCancelId === order.orderId;

                return (
                  <tr key={order.orderId}>
                    <td>
                      <input
                        type="checkbox"
                        className="admin-checkbox"
                        checked={isSelected}
                        aria-label={`Select order ${order.orderId}`}
                        onChange={() => toggleOrderSelection(order.orderId)}
                      />
                    </td>
                    <td>
                      <Link
                        href={`/admin/orders/${encodeURIComponent(order.orderId)}`}
                        className="admin-mono-pill"
                      >
                        {order.orderId}
                      </Link>
                      <div className="caption" style={{ marginTop: "4px" }}>
                        {formatBangkokDateTime(order.createdAt)}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{order.fullName}</div>
                      <div className="caption">{order.phone}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {order.universityNameEn}
                      </div>
                      <div className="caption">
                        {order.deliveryMethod === "pickup"
                          ? `Pickup${order.pickupPointLabel ? ` · ${order.pickupPointLabel}` : ""}`
                          : order.trackingNumber
                            ? `Shipping · ${order.shippingProvider ? `${order.shippingProvider} ` : ""}${order.trackingNumber}`
                            : "Shipping"}
                      </div>
                    </td>
                    <td>
                      <span
                        className={getAdminPaymentBadgeClass(
                          order.paymentStatus
                        )}
                      >
                        {ADMIN_PAYMENT_LABELS[order.paymentStatus]}
                      </span>
                    </td>
                    <td>
                      <span
                        className={getAdminFulfillmentBadgeClass(
                          order.fulfillmentStatus
                        )}
                      >
                        {ADMIN_FULFILLMENT_LABELS[order.fulfillmentStatus]}
                      </span>
                    </td>
                    <td className="admin-table-num">
                      <div style={{ fontWeight: 700 }}>
                        {formatThb(order.totalThb)}
                      </div>
                      <div className="caption">
                        {`${order.itemCount} ${order.itemCount === 1 ? "jersey" : "jerseys"}`}
                      </div>
                    </td>
                    <td>
                      <div className="uni-actions-row">
                        <Link
                          href={`/admin/orders/${encodeURIComponent(order.orderId)}`}
                          className="admin-btn admin-btn-sm admin-btn-primary"
                        >
                          <ExternalLink
                            size={13}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Manage</span>
                        </Link>

                        {order.fulfillmentStatus !== "cancelled" &&
                        !isConfirmingCancel ? (
                          <button
                            type="button"
                            className="admin-btn admin-btn-sm"
                            onClick={() => setConfirmCancelId(order.orderId)}
                          >
                            <Ban size={13} strokeWidth={1.75} aria-hidden="true" />
                            <span>Cancel</span>
                          </button>
                        ) : null}

                        {isConfirmingCancel ? (
                          <>
                            <button
                              type="button"
                              className="admin-btn admin-btn-sm admin-btn-danger"
                              disabled={cancellingId === order.orderId}
                              onClick={() => void handleQuickCancel(order)}
                            >
                              {cancellingId === order.orderId
                                ? "Cancelling…"
                                : "Confirm Cancel"}
                            </button>
                            <button
                              type="button"
                              className="admin-btn admin-btn-sm admin-btn-ghost"
                              onClick={() => setConfirmCancelId(null)}
                            >
                              Keep
                            </button>
                          </>
                        ) : null}

                        <button
                          type="button"
                          className="admin-btn admin-btn-sm admin-btn-danger admin-btn-icon"
                          title={`Permanently delete ${order.orderId}`}
                          aria-label={`Permanently delete ${order.orderId}`}
                          onClick={() => setDeleteTarget(order)}
                        >
                          <Trash2
                            size={14}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="admin-pagination">
        <p className="caption flush-bottom" role="status">
          {`Page ${filters.page} of ${totalPages} · ${totalCount.toLocaleString()} ${totalCount === 1 ? "order" : "orders"}`}
        </p>

        <div className="uni-actions-row">
          <select
            aria-label="Orders per page"
            className="admin-input admin-input-compact admin-select"
            style={{ width: "auto" }}
            value={filters.pageSize}
            onChange={(event) =>
              applyFilterPatch({ pageSize: Number(event.target.value), page: 1 })
            }
          >
            {[10, 20, 30, 50].map((size) => (
              <option key={size} value={size}>
                {`${size} / page`}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-icon"
            aria-label="Previous page"
            disabled={loading || filters.page <= 1}
            onClick={() => applyFilterPatch({ page: filters.page - 1 })}
          >
            <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-icon"
            aria-label="Next page"
            disabled={loading || filters.page >= totalPages}
            onClick={() => applyFilterPatch({ page: filters.page + 1 })}
          >
            <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      {bulkOpen ? (
        <OrderBulkStatusDialog
          targets={selectedOrders}
          onClose={() => setBulkOpen(false)}
          onApplied={async ({ updatedCount, skipped }) => {
            await fetchOrders(filters);
            setNotice({
              tone: skipped.length > 0 ? "warn" : "ok",
              text:
                skipped.length > 0
                  ? `Updated ${updatedCount} orders. Skipped ${skipped.length}: ${skipped
                      .slice(0, 3)
                      .map((s) => `${s.orderId} (${s.reason})`)
                      .join(", ")}.`
                  : `Updated status on ${updatedCount} ${updatedCount === 1 ? "order" : "orders"}.`
            });
          }}
        />
      ) : null}

      {deleteTarget ? (
        <OrderDeleteDialog
          orderId={deleteTarget.orderId}
          customerName={deleteTarget.fullName}
          itemCount={deleteTarget.itemCount}
          totalThb={deleteTarget.totalThb}
          onClose={() => setDeleteTarget(null)}
          onDeleted={async (message) => {
            await fetchOrders(filters);
            setNotice({ tone: "ok", text: message });
          }}
        />
      ) : null}
    </>
  );
}
