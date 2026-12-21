import { isJerseySize, type JerseySize } from "@/lib/domain/sizes";

export const SIZE_GUIDE_UNITS = ["in", "cm"] as const;

export type SizeGuideUnit = (typeof SIZE_GUIDE_UNITS)[number];

export type SizeGuideColumn = {
  id: string;
  label: string;
};

export type SizeGuideRow = {
  size: JerseySize;
  values: Record<string, number>;
};

export type CollectionSizeGuide = {
  unit: SizeGuideUnit;
  columns: SizeGuideColumn[];
  rows: SizeGuideRow[];
  note: string | null;
};

export const MAX_SIZE_GUIDE_COLUMNS = 8;
export const MAX_SIZE_GUIDE_COLUMN_LABEL_LENGTH = 48;
export const MAX_SIZE_GUIDE_NOTE_LENGTH = 300;
export const MAX_SIZE_GUIDE_MEASUREMENT_VALUE = 500;

const COLUMN_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,31}$/;

export function isSizeGuideUnit(value: unknown): value is SizeGuideUnit {
  return value === "in" || value === "cm";
}

export function getSizeGuideUnitMeta(unit: SizeGuideUnit): {
  short: string;
  labelEn: string;
  labelTh: string;
} {
  if (unit === "cm") {
    return {
      short: "cm",
      labelEn: "Centimeters (cm)",
      labelTh: "ซม. (cm)"
    };
  }
  return {
    short: "in",
    labelEn: "Inches (in)",
    labelTh: "นิ้ว (in)"
  };
}

export function roundMeasurement(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatMeasurementValue(value: number): string {
  if (!Number.isFinite(value)) return "";
  const rounded = roundMeasurement(value);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/**
 * Tolerant normalizer for reading persisted `size_guide` JSONB from the
 * database without throwing on legacy/null values.
 */
export function normalizeSizeGuide(raw: unknown): CollectionSizeGuide | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const obj = raw as Record<string, unknown>;
  const unit: SizeGuideUnit = isSizeGuideUnit(obj.unit) ? obj.unit : "in";
  const rawColumns = Array.isArray(obj.columns) ? obj.columns : [];
  const rawRows = Array.isArray(obj.rows) ? obj.rows : [];

  const columns: SizeGuideColumn[] = [];
  const seenColIds = new Set<string>();

  for (const col of rawColumns) {
    if (!col || typeof col !== "object") continue;
    const rec = col as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    const label = typeof rec.label === "string" ? rec.label.trim() : "";
    if (!id || !label || seenColIds.has(id)) continue;
    seenColIds.add(id);
    columns.push({ id, label: label.slice(0, MAX_SIZE_GUIDE_COLUMN_LABEL_LENGTH) });
    if (columns.length >= MAX_SIZE_GUIDE_COLUMNS) break;
  }

  if (columns.length === 0) {
    return null;
  }

  const rows: SizeGuideRow[] = [];
  const seenSizes = new Set<JerseySize>();

  for (const row of rawRows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    if (typeof rec.size !== "string" || !isJerseySize(rec.size)) continue;
    if (seenSizes.has(rec.size)) continue;

    const rawValues =
      rec.values && typeof rec.values === "object" && !Array.isArray(rec.values)
        ? (rec.values as Record<string, unknown>)
        : {};

    const values: Record<string, number> = {};
    let rowValid = true;

    for (const col of columns) {
      const num =
        typeof rawValues[col.id] === "number"
          ? (rawValues[col.id] as number)
          : Number(rawValues[col.id]);
      if (
        !Number.isFinite(num) ||
        num <= 0 ||
        num > MAX_SIZE_GUIDE_MEASUREMENT_VALUE
      ) {
        rowValid = false;
        break;
      }
      values[col.id] = roundMeasurement(num);
    }

    if (rowValid) {
      seenSizes.add(rec.size);
      rows.push({ size: rec.size, values });
    }
  }

  if (rows.length === 0) {
    return null;
  }

  const noteRaw = typeof obj.note === "string" ? obj.note.trim() : "";
  const note =
    noteRaw.length > 0 ? noteRaw.slice(0, MAX_SIZE_GUIDE_NOTE_LENGTH) : null;

  return { unit, columns, rows, note };
}

export type SizeGuideValidationResult =
  | { ok: true; value: CollectionSizeGuide | null }
  | { ok: false; message: string; fieldErrors: Record<string, string> };

/**
 * Strict validator for admin API writes and editor pre-save validation.
 * Rejects duplicate size rows, blank column names, and invalid/non-positive
 * decimal values. Accepts `null` or empty `{ columns: [], rows: [] }` to clear
 * the structured table cleanly.
 */
export function validateSizeGuideInput(raw: unknown): SizeGuideValidationResult {
  if (raw === null) {
    return { ok: true, value: null };
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      ok: false,
      message: "Size guide must be a structured table object or null.",
      fieldErrors: { sizeGuide: "Invalid size guide format." }
    };
  }

  const obj = raw as Record<string, unknown>;
  const fieldErrors: Record<string, string> = {};

  if (!isSizeGuideUnit(obj.unit)) {
    fieldErrors["sizeGuide.unit"] = 'Unit must be "in" (inches) or "cm" (centimeters).';
  }
  const unit: SizeGuideUnit = isSizeGuideUnit(obj.unit) ? obj.unit : "in";

  if (!Array.isArray(obj.columns) || !Array.isArray(obj.rows)) {
    return {
      ok: false,
      message: "Size guide must provide columns and rows arrays.",
      fieldErrors: { sizeGuide: "Columns and rows are required." }
    };
  }

  // Empty columns and empty rows clears the structured size guide cleanly.
  if (obj.columns.length === 0 && obj.rows.length === 0) {
    return { ok: true, value: null };
  }

  if (obj.columns.length === 0) {
    fieldErrors["sizeGuide.columns"] = "Add at least one measurement column.";
  } else if (obj.columns.length > MAX_SIZE_GUIDE_COLUMNS) {
    fieldErrors["sizeGuide.columns"] = `Up to ${MAX_SIZE_GUIDE_COLUMNS} measurement columns are supported.`;
  }

  if (obj.rows.length === 0) {
    fieldErrors["sizeGuide.rows"] = "Add at least one size row (XS–10XL).";
  }

  const columns: SizeGuideColumn[] = [];
  const seenColIds = new Set<string>();

  obj.columns.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      fieldErrors[`sizeGuide.column.${index}`] = "Invalid measurement column.";
      return;
    }
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    const label = typeof rec.label === "string" ? rec.label.trim() : "";

    if (!id || !COLUMN_ID_PATTERN.test(id)) {
      fieldErrors[`sizeGuide.column.${index}`] = "Invalid column identifier.";
      return;
    }
    if (seenColIds.has(id)) {
      fieldErrors[`sizeGuide.column.${index}`] = "Duplicate column identifier.";
      return;
    }
    if (!label) {
      fieldErrors[`sizeGuide.column.${index}`] = "Column name is required.";
      return;
    }
    if (label.length > MAX_SIZE_GUIDE_COLUMN_LABEL_LENGTH) {
      fieldErrors[`sizeGuide.column.${index}`] =
        `Column name must be ${MAX_SIZE_GUIDE_COLUMN_LABEL_LENGTH} characters or fewer.`;
      return;
    }

    seenColIds.add(id);
    columns.push({ id, label });
  });

  const rows: SizeGuideRow[] = [];
  const seenSizes = new Set<JerseySize>();

  obj.rows.forEach((item, rowIndex) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      fieldErrors[`sizeGuide.row.${rowIndex}`] = "Invalid size row.";
      return;
    }
    const rec = item as Record<string, unknown>;
    const rawSize = typeof rec.size === "string" ? rec.size.trim() : "";
    if (!isJerseySize(rawSize)) {
      fieldErrors[`sizeGuide.row.${rowIndex}.size`] =
        "Size must be a canonical jersey size (XS–10XL).";
      return;
    }
    if (seenSizes.has(rawSize)) {
      fieldErrors[`sizeGuide.row.${rowIndex}.size`] =
        `Duplicate size row "${rawSize}". Each size can appear only once.`;
      return;
    }
    seenSizes.add(rawSize);

    const rawValues =
      rec.values && typeof rec.values === "object" && !Array.isArray(rec.values)
        ? (rec.values as Record<string, unknown>)
        : {};

    const values: Record<string, number> = {};
    for (const col of columns) {
      const cell = rawValues[col.id];
      const str =
        typeof cell === "string"
          ? cell.trim()
          : typeof cell === "number"
            ? String(cell)
            : "";
      if (!str) {
        fieldErrors[`sizeGuide.cell.${rowIndex}.${col.id}`] =
          `Enter ${col.label} for ${rawSize}.`;
        continue;
      }
      const num = Number(str);
      if (
        !Number.isFinite(num) ||
        num <= 0 ||
        num > MAX_SIZE_GUIDE_MEASUREMENT_VALUE
      ) {
        fieldErrors[`sizeGuide.cell.${rowIndex}.${col.id}`] =
          `Measurement must be a positive number (up to ${MAX_SIZE_GUIDE_MEASUREMENT_VALUE}).`;
        continue;
      }
      values[col.id] = roundMeasurement(num);
    }

    rows.push({ size: rawSize, values });
  });

  let note: string | null = null;
  if (obj.note !== undefined && obj.note !== null) {
    if (typeof obj.note !== "string") {
      fieldErrors["sizeGuide.note"] = "Measurement note must be text.";
    } else {
      const trimmed = obj.note.trim();
      if (trimmed.length > MAX_SIZE_GUIDE_NOTE_LENGTH) {
        fieldErrors["sizeGuide.note"] =
          `Note must be ${MAX_SIZE_GUIDE_NOTE_LENGTH} characters or fewer.`;
      } else {
        note = trimmed.length > 0 ? trimmed : null;
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      message: "Please fix the highlighted Size Guide fields before saving.",
      fieldErrors
    };
  }

  return {
    ok: true,
    value: { unit, columns, rows, note }
  };
}

export function createStarterSizeGuide(
  unit: SizeGuideUnit = "in"
): CollectionSizeGuide {
  const chestColId = "chest";
  const lengthColId = "length";

  if (unit === "cm") {
    return {
      unit: "cm",
      columns: [
        { id: chestColId, label: "รอบอก / Chest" },
        { id: lengthColId, label: "ความยาว / Length" }
      ],
      rows: [
        { size: "XS", values: { [chestColId]: 86.5, [lengthColId]: 61 } },
        { size: "S", values: { [chestColId]: 91.5, [lengthColId]: 63.5 } },
        { size: "M", values: { [chestColId]: 96.5, [lengthColId]: 66 } },
        { size: "L", values: { [chestColId]: 101.5, [lengthColId]: 68.5 } },
        { size: "XL", values: { [chestColId]: 106.5, [lengthColId]: 71 } },
        { size: "2XL", values: { [chestColId]: 112, [lengthColId]: 73.5 } },
        { size: "3XL", values: { [chestColId]: 117, [lengthColId]: 76 } },
        { size: "4XL", values: { [chestColId]: 122, [lengthColId]: 78.5 } },
        { size: "5XL", values: { [chestColId]: 127, [lengthColId]: 81.5 } }
      ],
      note: "วัดจากขนาดตัวเสื้อจริง อาจคลาดเคลื่อนประมาณ ±1 ซม."
    };
  }

  return {
    unit: "in",
    columns: [
      { id: chestColId, label: "รอบอก / Chest" },
      { id: lengthColId, label: "ความยาว / Length" }
    ],
    rows: [
      { size: "XS", values: { [chestColId]: 34, [lengthColId]: 24 } },
      { size: "S", values: { [chestColId]: 36, [lengthColId]: 25 } },
      { size: "M", values: { [chestColId]: 38, [lengthColId]: 26 } },
      { size: "L", values: { [chestColId]: 40, [lengthColId]: 27 } },
      { size: "XL", values: { [chestColId]: 42, [lengthColId]: 28 } },
      { size: "2XL", values: { [chestColId]: 44, [lengthColId]: 29 } },
      { size: "3XL", values: { [chestColId]: 46, [lengthColId]: 30 } },
      { size: "4XL", values: { [chestColId]: 48, [lengthColId]: 31 } },
      { size: "5XL", values: { [chestColId]: 50, [lengthColId]: 32 } }
    ],
    note: "วัดจากขนาดตัวเสื้อจริง อาจคลาดเคลื่อนประมาณ ±0.5 นิ้ว"
  };
}

export function summarizeSizeGuide(
  guide: CollectionSizeGuide | null
): string | null {
  if (!guide || guide.rows.length === 0 || guide.columns.length === 0) {
    return null;
  }
  const unitMeta = getSizeGuideUnitMeta(guide.unit);
  return `${guide.rows.length} ${guide.rows.length === 1 ? "size" : "sizes"} × ${guide.columns.length} ${guide.columns.length === 1 ? "column" : "columns"} (${unitMeta.short})`;
}
