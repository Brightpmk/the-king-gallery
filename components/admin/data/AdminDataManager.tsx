"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  X
} from "lucide-react";
import {
  ADMIN_DATA_TABLES,
  ADMIN_DATA_TABLE_IDS,
  type AdminDataColumn,
  type AdminDataPageResponse,
  type AdminDataTableId
} from "@/lib/admin/data";
import { formatBangkokDateTime } from "@/lib/domain/orders";

type AdminDataManagerProps = {
  initialData: AdminDataPageResponse;
};

function formatDataCell(
  value: string | number | boolean | null | undefined,
  col: AdminDataColumn
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (col.kind === "boolean") return value ? "Yes" : "No";
  if (col.kind === "number") return Number(value).toLocaleString();
  if (col.kind === "datetime" && typeof value === "string") {
    return formatBangkokDateTime(value);
  }
  return String(value);
}

export function AdminDataManager({ initialData }: AdminDataManagerProps) {
  const [table, setTable] = useState<AdminDataTableId>(initialData.table);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(initialData.page);
  const [pageSize, setPageSize] = useState(initialData.pageSize);
  const [data, setData] = useState<AdminDataPageResponse>(initialData);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "ok" | "bad";
    text: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const loadTable = useCallback(
    async (opts: {
      table: AdminDataTableId;
      search: string;
      dateFrom: string;
      dateTo: string;
      page: number;
      pageSize: number;
      includeCounts?: boolean;
    }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const includeCounts = opts.includeCounts ?? false;
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("table", opts.table);
        if (opts.search.trim()) params.set("search", opts.search.trim());
        if (opts.dateFrom) params.set("dateFrom", opts.dateFrom);
        if (opts.dateTo) params.set("dateTo", opts.dateTo);
        params.set("page", String(opts.page));
        params.set("pageSize", String(opts.pageSize));
        if (!includeCounts) {
          params.set("includeCounts", "0");
        }

        const response = await fetch(`/api/admin/data?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal
        });
        const payload = (await response.json().catch(() => ({}))) as Partial<
          AdminDataPageResponse & { message?: string }
        >;
        if (!response.ok || !payload.ok || !Array.isArray(payload.rows)) {
          setNotice({
            tone: "bad",
            text: payload.message || "Unable to load operational data."
          });
          return;
        }
        setData((prev) => ({
          ...(payload as AdminDataPageResponse),
          counts: includeCounts ? (payload.counts ?? prev.counts) : prev.counts
        }));
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setNotice({
          tone: "bad",
          text: "Network error while loading operational data."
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
      if (searchInput !== search) {
        setSearch(searchInput);
        setPage(1);
        void loadTable({
          table,
          search: searchInput,
          dateFrom,
          dateTo,
          page: 1,
          pageSize
        });
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput, search, table, dateFrom, dateTo, pageSize, loadTable]);

  function selectTab(nextTable: AdminDataTableId) {
    setTable(nextTable);
    setSearchInput("");
    setSearch("");
    setPage(1);
    void loadTable({
      table: nextTable,
      search: "",
      dateFrom,
      dateTo,
      page: 1,
      pageSize
    });
  }

  function updateDates(nextFrom: string, nextTo: string) {
    setDateFrom(nextFrom);
    setDateTo(nextTo);
    setPage(1);
    void loadTable({
      table,
      search,
      dateFrom: nextFrom,
      dateTo: nextTo,
      page: 1,
      pageSize,
      includeCounts: true
    });
  }

  async function handleExportWorkbook() {
    setExporting(true);
    setNotice(null);
    try {
      const params = new URLSearchParams();
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      const response = await fetch(
        `/api/admin/data/export?${params.toString()}`,
        { cache: "no-store" }
      );
      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        setNotice({
          tone: "bad",
          text: err.message || "Unable to export workbook."
        });
        return;
      }

      const blob = await response.blob();
      const filename =
        response.headers
          .get("content-disposition")
          ?.match(/filename="([^"]+)"/)?.[1] ?? "king-gallery-data.xlsx";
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
        text: `Exported multi-sheet operational workbook (${filename}). Raw private slip references and secrets are excluded.`
      });
    } catch {
      setNotice({
        tone: "bad",
        text: "Network error while exporting workbook."
      });
    } finally {
      setExporting(false);
    }
  }

  const def = ADMIN_DATA_TABLES[table];
  const offset = (data.page - 1) * data.pageSize;

  return (
    <>
      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">Staff-Only Operational Tables</p>
          <h2 className="display-md">Data Workspace</h2>
          <p className="body-sm flush-bottom">
            Inspect historical order snapshots, jersey items, and live catalog
            tables. Excel workbook exports cover{" "}
            {dateFrom || dateTo
              ? `orders/items from ${dateFrom || "beginning"} to ${dateTo || "today"} (Bangkok) plus full catalog tables`
              : "all operational tables"}
            , preserve leading zeros, and omit raw private slip references.
          </p>
        </div>

        <div className="admin-head-controls">
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            disabled={loading}
            onClick={() =>
              void loadTable({
                table,
                search,
                dateFrom,
                dateTo,
                page,
                pageSize,
                includeCounts: true
              })
            }
          >
            <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{loading ? "Loading…" : "Refresh"}</span>
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-primary"
            disabled={exporting}
            onClick={() => void handleExportWorkbook()}
          >
            <Download size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{exporting ? "Exporting…" : "Export All .xlsx"}</span>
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

      <div className="admin-tabs" role="tablist" aria-label="Operational tables">
        {ADMIN_DATA_TABLE_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={table === id}
            className="admin-tab-btn"
            onClick={() => selectTab(id)}
          >
            <span>{ADMIN_DATA_TABLES[id].label}</span>
            <span className="admin-badge admin-badge-muted">
              {data.counts[id].toLocaleString()}
            </span>
          </button>
        ))}
      </div>

      <section className="admin-filter-card" aria-label="Filter table rows">
        <div className="admin-filter-grid">
          <div className="admin-field">
            <label htmlFor="data-search" className="admin-label">
              {`Search ${def.label}`}
            </label>
            <input
              id="data-search"
              type="search"
              className="admin-input admin-input-compact"
              placeholder={`Filter ${def.label.toLowerCase()}…`}
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="data-from" className="admin-label">
              Orders / Items From (Bangkok)
            </label>
            <input
              id="data-from"
              type="date"
              className="admin-input admin-input-compact"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(event) => updateDates(event.target.value, dateTo)}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="data-to" className="admin-label">
              Orders / Items To (Bangkok)
            </label>
            <input
              id="data-to"
              type="date"
              className="admin-input admin-input-compact"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(event) => updateDates(dateFrom, event.target.value)}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="data-page-size" className="admin-label">
              Rows per page
            </label>
            <select
              id="data-page-size"
              className="admin-input admin-input-compact admin-select"
              value={pageSize}
              onChange={(event) => {
                const nextSize = Number(event.target.value);
                setPageSize(nextSize);
                setPage(1);
                void loadTable({
                  table,
                  search,
                  dateFrom,
                  dateTo,
                  page: 1,
                  pageSize: nextSize
                });
              }}
            >
              {[25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {`${size} rows`}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div
        className="admin-table-wrap"
        role="region"
        aria-label={`${def.label} records`}
        tabIndex={0}
      >
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">#</th>
              {def.columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={col.kind === "number" ? "admin-table-num" : undefined}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={def.columns.length + 1}
                  className="admin-table-empty"
                >
                  {loading
                    ? `Loading ${def.label.toLowerCase()}…`
                    : `No ${def.label.toLowerCase()} match these filters.`}
                </td>
              </tr>
            ) : (
              data.rows.map((row, idx) => (
                <tr key={`${table}-${offset + idx}`}>
                  <td>{offset + idx + 1}</td>
                  {def.columns.map((col) => (
                    <td
                      key={col.key}
                      className={
                        col.kind === "number" ? "admin-table-num" : undefined
                      }
                    >
                      {formatDataCell(row[col.key], col)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="admin-pagination">
        <p className="caption flush-bottom" role="status">
          {`Page ${data.page} of ${data.totalPages} · ${data.totalCount.toLocaleString()} matching rows · Updated ${formatBangkokDateTime(data.loadedAt)} (Bangkok)`}
        </p>

        <div className="uni-actions-row">
          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-icon"
            aria-label="Previous page"
            disabled={loading || data.page <= 1}
            onClick={() => {
              const prevPage = data.page - 1;
              setPage(prevPage);
              void loadTable({
                table,
                search,
                dateFrom,
                dateTo,
                page: prevPage,
                pageSize
              });
            }}
          >
            <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-icon"
            aria-label="Next page"
            disabled={loading || data.page >= data.totalPages}
            onClick={() => {
              const nextPage = data.page + 1;
              setPage(nextPage);
              void loadTable({
                table,
                search,
                dateFrom,
                dateTo,
                page: nextPage,
                pageSize
              });
            }}
          >
            <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );
}
