"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent
} from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Plus,
  Ruler,
  Sparkles,
  Trash2,
  Upload,
  X
} from "lucide-react";
import { StoreImage } from "@/components/StoreImage";
import { validatePublicImageClientFile } from "@/lib/media/limits";
import { JERSEY_SIZES, type JerseySize } from "@/lib/domain/sizes";
import {
  MAX_SIZE_GUIDE_COLUMNS,
  MAX_SIZE_GUIDE_COLUMN_LABEL_LENGTH,
  MAX_SIZE_GUIDE_NOTE_LENGTH,
  SIZE_GUIDE_UNITS,
  createStarterSizeGuide,
  formatMeasurementValue,
  getSizeGuideUnitMeta,
  validateSizeGuideInput,
  type CollectionSizeGuide,
  type SizeGuideUnit
} from "@/lib/domain/size-guide";
import { formatThb } from "@/lib/format";
import type { AdminCollectionRecord } from "@/lib/server/supabase/collection-admin-repository";

type SizeGuideDialogProps = {
  universityName: string;
  collection: AdminCollectionRecord;
  onClose: () => void;
  onSaved: (
    message: string,
    updated?: AdminCollectionRecord
  ) => void | Promise<void>;
};

type DraftColumn = {
  id: string;
  label: string;
};

type DraftRow = {
  size: JerseySize;
  values: Record<string, string>;
};

function makeColumnId(existing: readonly DraftColumn[]): string {
  const taken = new Set(existing.map((c) => c.id));
  let index = existing.length + 1;
  while (taken.has(`col_${index}`)) {
    index += 1;
  }
  return `col_${index}`;
}

function hydrateDraft(guide: CollectionSizeGuide | null): {
  unit: SizeGuideUnit;
  columns: DraftColumn[];
  rows: DraftRow[];
  note: string;
} {
  if (!guide) {
    return { unit: "in", columns: [], rows: [], note: "" };
  }
  return {
    unit: guide.unit,
    columns: guide.columns.map((c) => ({ id: c.id, label: c.label })),
    rows: guide.rows.map((r) => ({
      size: r.size,
      values: Object.fromEntries(
        guide.columns.map((c) => [
          c.id,
          r.values[c.id] !== undefined ? formatMeasurementValue(r.values[c.id]!) : ""
        ])
      )
    })),
    note: guide.note ?? ""
  };
}

export function SizeGuideDialog({
  universityName,
  collection,
  onClose,
  onSaved
}: SizeGuideDialogProps) {
  const initial = hydrateDraft(collection.sizeGuide);
  const [unit, setUnit] = useState<SizeGuideUnit>(initial.unit);
  const [columns, setColumns] = useState<DraftColumn[]>(initial.columns);
  const [rows, setRows] = useState<DraftRow[]>(initial.rows);
  const [note, setNote] = useState<string>(initial.note);
  const [illustrationUrl, setIllustrationUrl] = useState<string | null>(
    collection.sizeChartImageUrl
  );
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaMessage, setMediaMessage] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting && !mediaBusy) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, submitting, mediaBusy]);

  async function handleIllustrationUpload(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!selected) return;

    const check = validatePublicImageClientFile(selected);
    if (!check.ok) {
      setMediaError(check.message);
      return;
    }

    setMediaBusy(true);
    setMediaError("");
    setMediaMessage("");
    try {
      const formData = new FormData();
      formData.append("slot", "size_chart");
      formData.append("file", selected);
      const response = await fetch(
        `/api/admin/collections/${collection.id}/media`,
        { method: "POST", body: formData }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        collection?: AdminCollectionRecord;
        message?: string;
      };
      if (!response.ok || !payload.ok || !payload.collection) {
        setMediaError(
          payload.message || "Unable to upload measurement illustration."
        );
        return;
      }
      setIllustrationUrl(payload.collection.sizeChartImageUrl);
      setMediaMessage("Updated measurement illustration.");
      await onSaved(
        `Updated size chart illustration for "${collection.name}".`,
        payload.collection
      );
    } catch {
      setMediaError("Network error while uploading measurement illustration.");
    } finally {
      setMediaBusy(false);
    }
  }

  async function handleIllustrationRemove() {
    setMediaBusy(true);
    setMediaError("");
    setMediaMessage("");
    try {
      const response = await fetch(
        `/api/admin/collections/${collection.id}/media?slot=size_chart`,
        { method: "DELETE" }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        collection?: AdminCollectionRecord;
        message?: string;
      };
      if (!response.ok || !payload.ok || !payload.collection) {
        setMediaError(
          payload.message || "Unable to remove measurement illustration."
        );
        return;
      }
      setIllustrationUrl(null);
      setMediaMessage("Removed measurement illustration.");
      await onSaved(
        `Removed size chart illustration for "${collection.name}".`,
        payload.collection
      );
    } catch {
      setMediaError("Network error while removing measurement illustration.");
    } finally {
      setMediaBusy(false);
    }
  }

  const usedSizes = new Set(rows.map((r) => r.size));
  const nextAvailableSize =
    JERSEY_SIZES.find((size) => !usedSizes.has(size)) ?? null;

  function loadTemplate(targetUnit: SizeGuideUnit) {
    const starter = createStarterSizeGuide(targetUnit);
    const hydrated = hydrateDraft(starter);
    setUnit(hydrated.unit);
    setColumns(hydrated.columns);
    setRows(hydrated.rows);
    setNote(hydrated.note);
    setFieldErrors({});
    setFormError("");
  }

  function handleClearTable() {
    setColumns([]);
    setRows([]);
    setNote("");
    setFieldErrors({});
    setFormError("");
  }

  function handleAddColumn() {
    if (columns.length >= MAX_SIZE_GUIDE_COLUMNS) return;
    const id = makeColumnId(columns);
    const nextCols = [...columns, { id, label: `Column ${columns.length + 1}` }];
    setColumns(nextCols);
    setRows((prev) =>
      prev.map((row) => ({
        ...row,
        values: { ...row.values, [id]: "" }
      }))
    );
    if (rows.length === 0) {
      setRows([{ size: "M", values: { [id]: "" } }]);
    }
    setFieldErrors({});
  }

  function handleRenameColumn(index: number, label: string) {
    setColumns((prev) =>
      prev.map((col, i) => (i === index ? { ...col, label } : col))
    );
  }

  function handleMoveColumn(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= columns.length) return;
    setColumns((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (!moved) return prev;
      next.splice(target, 0, moved);
      return next;
    });
  }

  function handleRemoveColumn(colId: string) {
    const remainingCols = columns.filter((c) => c.id !== colId);
    setColumns(remainingCols);
    if (remainingCols.length === 0) {
      setRows([]);
    } else {
      setRows((prev) =>
        prev.map((row) => {
          const nextValues = { ...row.values };
          delete nextValues[colId];
          return { ...row, values: nextValues };
        })
      );
    }
    setFieldErrors({});
  }

  function handleAddRow() {
    if (!nextAvailableSize) return;
    let activeCols = columns;
    if (activeCols.length === 0) {
      activeCols = [
        { id: "chest", label: "รอบอก / Chest" },
        { id: "length", label: "ความยาว / Length" }
      ];
      setColumns(activeCols);
    }
    const emptyValues = Object.fromEntries(activeCols.map((c) => [c.id, ""]));
    setRows((prev) => [...prev, { size: nextAvailableSize, values: emptyValues }]);
    setFieldErrors({});
  }

  function handleChangeRowSize(rowIndex: number, nextSize: JerseySize) {
    setRows((prev) =>
      prev.map((row, i) => (i === rowIndex ? { ...row, size: nextSize } : row))
    );
    setFieldErrors({});
  }

  function handleChangeCell(rowIndex: number, colId: string, rawValue: string) {
    setRows((prev) =>
      prev.map((row, i) =>
        i === rowIndex
          ? { ...row, values: { ...row.values, [colId]: rawValue } }
          : row
      )
    );
  }

  function handleMoveRow(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    setRows((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (!moved) return prev;
      next.splice(target, 0, moved);
      return next;
    });
  }

  function handleRemoveRow(index: number) {
    setRows((prev) => prev.filter((_, i) => i !== index));
    setFieldErrors({});
  }

  // Build payload & check live preview validity
  const draftPayload =
    columns.length === 0 && rows.length === 0
      ? null
      : {
          unit,
          columns,
          rows,
          note: note.trim() || null
        };

  const previewCheck = validateSizeGuideInput(draftPayload);
  const previewGuide = previewCheck.ok ? previewCheck.value : null;
  const previewHasSurchargeColumn = Boolean(
    previewGuide?.rows.some(
      (row) => (collection.sizeSurcharges[row.size] ?? 0) > 0
    )
  );
  const unitMeta = getSizeGuideUnitMeta(unit);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError("");

    const validation = validateSizeGuideInput(draftPayload);
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setFormError(validation.message);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/admin/collections/${collection.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sizeGuide: validation.value })
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        collection?: AdminCollectionRecord;
        message?: string;
        fieldErrors?: Record<string, string>;
      };

      if (!response.ok || !payload.ok) {
        if (payload.fieldErrors) {
          setFieldErrors(payload.fieldErrors);
        }
        setFormError(payload.message || "Unable to save Size Guide.");
        return;
      }

      await onSaved(
        validation.value
          ? `Saved structured Size Guide for "${collection.name}".`
          : `Cleared structured Size Guide table for "${collection.name}".`,
        payload.collection
      );
      onClose();
    } catch {
      setFormError("Network error while saving Size Guide.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="size-guide-dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="admin-modal admin-modal-xl">
        <div className="admin-modal-head">
          <div>
            <p className="eyebrow">
              {universityName} · {collection.name}
            </p>
            <h2 id="size-guide-dialog-title">Dynamic Size Guide Editor</h2>
          </div>
          <button
            type="button"
            className="admin-btn admin-btn-ghost admin-btn-icon"
            aria-label="Close dialog"
            onClick={onClose}
            disabled={submitting}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form className="admin-login-form" onSubmit={handleSubmit}>
          <div className="sg-toolbar">
            <div className="sg-toolbar-group">
              <label htmlFor="sg-unit" className="admin-label">
                Measurement Unit
              </label>
              <select
                id="sg-unit"
                className="admin-input admin-input-compact sg-unit-select"
                value={unit}
                onChange={(event) => setUnit(event.target.value as SizeGuideUnit)}
              >
                {SIZE_GUIDE_UNITS.map((u) => {
                  const meta = getSizeGuideUnitMeta(u);
                  return (
                    <option key={u} value={u}>
                      {meta.labelEn}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="sg-toolbar-actions">
              {columns.length === 0 && rows.length === 0 ? (
                <button
                  type="button"
                  className="admin-btn admin-btn-sm admin-btn-primary"
                  onClick={() => loadTemplate(unit)}
                >
                  <Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Load Standard Template (XS–5XL)</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    disabled={columns.length >= MAX_SIZE_GUIDE_COLUMNS}
                    onClick={handleAddColumn}
                  >
                    <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Add Column</span>
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    disabled={!nextAvailableSize}
                    onClick={handleAddRow}
                  >
                    <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Add Size Row</span>
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn-sm admin-btn-danger"
                    onClick={handleClearTable}
                  >
                    <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Clear Table</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <p className="caption flush-bottom">
            Measurements support decimals (for example 38.5). Size surcharges
            are automatically pulled from this collection&apos;s pricing settings
            and shown in the storefront Size Guide without duplicating prices.
            Your uploaded Size Chart image remains available as an optional
            measurement illustration or fallback.
          </p>

          {columns.length === 0 && rows.length === 0 ? (
            <div className="sg-empty-panel">
              <Ruler size={24} strokeWidth={1.5} aria-hidden="true" />
              <p className="body-sm flush-bottom">
                No structured size table configured yet. Load the standard
                XS–5XL template or add your first column to build a custom
                table.
              </p>
              <div className="sg-empty-actions">
                <button
                  type="button"
                  className="admin-btn admin-btn-sm admin-btn-primary"
                  onClick={() => loadTemplate(unit)}
                >
                  <Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Load Standard Template ({unit})</span>
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-sm"
                  onClick={handleAddColumn}
                >
                  <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Start Blank Table</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="sg-editor-scroll">
                <table className="sg-editor-table">
                  <thead>
                    <tr>
                      <th className="sg-col-order" scope="col">
                        Order
                      </th>
                      <th className="sg-col-size" scope="col">
                        Size
                      </th>
                      {columns.map((col, colIndex) => (
                        <th key={col.id} scope="col" className="sg-col-measure">
                          <div className="sg-col-head-cell">
                            <input
                              type="text"
                              className="admin-input admin-input-compact"
                              aria-label={`Column ${colIndex + 1} name`}
                              maxLength={MAX_SIZE_GUIDE_COLUMN_LABEL_LENGTH}
                              placeholder="Column label"
                              value={col.label}
                              onChange={(event) =>
                                handleRenameColumn(colIndex, event.target.value)
                              }
                            />
                            <div className="sg-col-head-controls">
                              <button
                                type="button"
                                className="admin-btn admin-btn-ghost admin-btn-icon sg-mini-btn"
                                aria-label={`Move column ${col.label} left`}
                                disabled={colIndex === 0}
                                onClick={() => handleMoveColumn(colIndex, -1)}
                              >
                                <ArrowLeft size={13} strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                className="admin-btn admin-btn-ghost admin-btn-icon sg-mini-btn"
                                aria-label={`Move column ${col.label} right`}
                                disabled={colIndex === columns.length - 1}
                                onClick={() => handleMoveColumn(colIndex, 1)}
                              >
                                <ArrowRight size={13} strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                className="admin-btn admin-btn-ghost admin-btn-icon sg-mini-btn"
                                aria-label={`Remove column ${col.label}`}
                                onClick={() => handleRemoveColumn(col.id)}
                              >
                                <Trash2 size={13} strokeWidth={1.75} />
                              </button>
                            </div>
                            {fieldErrors[`sizeGuide.column.${colIndex}`] ? (
                              <span className="admin-field-error">
                                {fieldErrors[`sizeGuide.column.${colIndex}`]}
                              </span>
                            ) : null}
                          </div>
                        </th>
                      ))}
                      <th className="sg-col-surcharge" scope="col">
                        Surcharge
                      </th>
                      <th className="sg-col-remove" scope="col">
                        <span className="sr-only">Remove row</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, rowIndex) => {
                      const surcharge = collection.sizeSurcharges[row.size] ?? 0;
                      return (
                        <tr key={`${row.size}-${rowIndex}`}>
                          <td className="sg-col-order">
                            <div className="sg-row-order-btns">
                              <button
                                type="button"
                                className="admin-btn admin-btn-ghost admin-btn-icon sg-mini-btn"
                                aria-label={`Move ${row.size} up`}
                                disabled={rowIndex === 0}
                                onClick={() => handleMoveRow(rowIndex, -1)}
                              >
                                <ArrowUp size={13} strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                className="admin-btn admin-btn-ghost admin-btn-icon sg-mini-btn"
                                aria-label={`Move ${row.size} down`}
                                disabled={rowIndex === rows.length - 1}
                                onClick={() => handleMoveRow(rowIndex, 1)}
                              >
                                <ArrowDown size={13} strokeWidth={1.75} />
                              </button>
                            </div>
                          </td>
                          <td className="sg-col-size">
                            <select
                              className="admin-input admin-input-compact"
                              aria-label={`Row ${rowIndex + 1} size`}
                              value={row.size}
                              onChange={(event) =>
                                handleChangeRowSize(
                                  rowIndex,
                                  event.target.value as JerseySize
                                )
                              }
                            >
                              {JERSEY_SIZES.map((size) => (
                                <option
                                  key={size}
                                  value={size}
                                  disabled={
                                    size !== row.size && usedSizes.has(size)
                                  }
                                >
                                  {size}
                                </option>
                              ))}
                            </select>
                            {fieldErrors[`sizeGuide.row.${rowIndex}.size`] ? (
                              <span className="admin-field-error">
                                {fieldErrors[`sizeGuide.row.${rowIndex}.size`]}
                              </span>
                            ) : null}
                          </td>
                          {columns.map((col) => {
                            const cellError =
                              fieldErrors[`sizeGuide.cell.${rowIndex}.${col.id}`];
                            return (
                              <td key={col.id} className="sg-col-measure">
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  step="any"
                                  min={0.1}
                                  max={500}
                                  className="admin-input admin-input-compact"
                                  aria-label={`${row.size} ${col.label} (${unit})`}
                                  placeholder={`0.0 ${unit}`}
                                  value={row.values[col.id] ?? ""}
                                  onChange={(event) =>
                                    handleChangeCell(
                                      rowIndex,
                                      col.id,
                                      event.target.value
                                    )
                                  }
                                />
                                {cellError ? (
                                  <span className="admin-field-error">
                                    {cellError}
                                  </span>
                                ) : null}
                              </td>
                            );
                          })}
                          <td className="sg-col-surcharge">
                            <span className="sg-surcharge-pill">
                              {surcharge > 0 ? `+${formatThb(surcharge)}` : "฿0"}
                            </span>
                          </td>
                          <td className="sg-col-remove">
                            <button
                              type="button"
                              className="admin-btn admin-btn-ghost admin-btn-icon sg-mini-btn"
                              aria-label={`Remove size ${row.size}`}
                              onClick={() => handleRemoveRow(rowIndex)}
                            >
                              <Trash2 size={14} strokeWidth={1.75} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="admin-field">
                <label htmlFor="sg-note" className="admin-label">
                  Measurement Note (Optional)
                </label>
                <input
                  id="sg-note"
                  type="text"
                  className="admin-input"
                  maxLength={MAX_SIZE_GUIDE_NOTE_LENGTH}
                  placeholder="e.g. วัดจากขนาดตัวเสื้อจริง อาจคลาดเคลื่อน ±0.5 นิ้ว"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
                {fieldErrors["sizeGuide.note"] ? (
                  <p className="admin-field-error">
                    {fieldErrors["sizeGuide.note"]}
                  </p>
                ) : null}
              </div>
            </>
          )}

          {/* Live Storefront Preview */}
          <div className="sg-preview-card">
            <div className="sg-preview-head">
              <div>
                <span className="admin-label">Live Storefront Preview</span>
                <p className="caption flush-bottom">
                  {previewGuide
                    ? `Rendered as an accessible responsive table (${unitMeta.labelTh}) with automatic surcharge integration.`
                    : columns.length === 0 && rows.length === 0
                      ? illustrationUrl
                        ? "Table is empty — storefront will show the uploaded Size Chart image and surcharge grid."
                        : "Table is empty — storefront will show the surcharge grid only."
                      : "Complete all empty or invalid cells above to preview the storefront table."}
                </p>
              </div>
              {previewGuide ? (
                <span className="admin-badge admin-badge-ok">
                  {previewGuide.rows.length} sizes · {unitMeta.short}
                </span>
              ) : null}
            </div>

            {previewGuide ? (
              <div className="sg-preview-table-wrap">
                <table className="sg-preview-table">
                  <thead>
                    <tr>
                      <th scope="col">Size</th>
                      {previewGuide.columns.map((col) => (
                        <th key={col.id} scope="col">
                          {col.label} ({unitMeta.short})
                        </th>
                      ))}
                      {previewHasSurchargeColumn ? (
                        <th scope="col">Extra</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {previewGuide.rows.map((row) => {
                      const fee = collection.sizeSurcharges[row.size] ?? 0;
                      return (
                        <tr key={row.size}>
                          <th scope="row">{row.size}</th>
                          {previewGuide.columns.map((col) => (
                            <td key={col.id}>
                              {formatMeasurementValue(row.values[col.id] ?? 0)}
                            </td>
                          ))}
                          {previewHasSurchargeColumn ? (
                            <td>{fee > 0 ? `+${formatThb(fee)}` : "—"}</td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {previewGuide.note ? (
                  <p className="caption sg-preview-note">{previewGuide.note}</p>
                ) : null}
              </div>
            ) : null}

            <div className="sg-preview-illustration">
              <div className="sg-preview-head">
                <span className="caption">
                  Optional Measurement Illustration / Legacy Size Chart Image
                  (Lossless PNG/WebP/JPG ≤ 4.4 MB)
                </span>
                <div className="sg-toolbar-actions">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    aria-label="Upload size chart illustration"
                    disabled={submitting || mediaBusy}
                    onChange={handleIllustrationUpload}
                  />
                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    disabled={submitting || mediaBusy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={13} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {mediaBusy
                        ? "Working…"
                        : illustrationUrl
                          ? "Replace Image"
                          : "Upload Image"}
                    </span>
                  </button>
                  {illustrationUrl ? (
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-danger"
                      disabled={submitting || mediaBusy}
                      onClick={handleIllustrationRemove}
                    >
                      <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  ) : null}
                </div>
              </div>
              {mediaMessage ? (
                <p className="caption flush-bottom" style={{ color: "var(--ok, #195937)" }}>
                  {mediaMessage}
                </p>
              ) : null}
              {mediaError ? (
                <p className="admin-field-error" role="alert">
                  {mediaError}
                </p>
              ) : null}
              {illustrationUrl ? (
                <div className="sg-preview-illustration-box">
                  <StoreImage
                    src={illustrationUrl}
                    alt={`${collection.name} size illustration`}
                    sizes="280px"
                    fit="contain"
                    autoAspect
                  />
                </div>
              ) : null}
            </div>
          </div>

          {formError ? (
            <div className="admin-alert admin-alert-bad" role="alert">
              <span>{formError}</span>
            </div>
          ) : null}

          <div className="admin-modal-actions">
            <button
              type="button"
              className="admin-btn"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="admin-btn admin-btn-primary"
              disabled={submitting}
            >
              {submitting ? "Saving…" : "Save Size Guide"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
