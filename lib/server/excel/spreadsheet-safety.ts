import "server-only";

import type ExcelJS from "exceljs";

const FORMULA_LEADING_PATTERN = /^(?:[\t\r\n]|[ \t\r\n]*[=+\-@])/;

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel DDE & formula execution)
 * while preserving literal text, casing, and leading zeros (e.g. "00", "007",
 * "99+") untouched.
 */
export function sanitizeSpreadsheetText(value: string | null | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }
  const str = String(value);
  if (str.length === 0) {
    return "";
  }
  return FORMULA_LEADING_PATTERN.test(str) ? `'${str}` : str;
}

/**
 * Formats an ISO timestamp in Asia/Bangkok as literal `YYYY-MM-DD HH:mm:ss`
 * so Excel displays consistent Thailand time across every staff workstation.
 */
export function formatSpreadsheetBangkokDateTime(
  value: string | null | undefined
): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return sanitizeSpreadsheetText(value);

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

export function getTodayBangkokFilenameDate(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * Applies monochrome publication styling, frozen header row, auto-filter,
 * and alternating row shading to an ExcelJS worksheet.
 */
export function styleAdminWorksheet(
  sheet: ExcelJS.Worksheet,
  columnCount: number
): void {
  const header = sheet.getRow(1);
  header.height = 28;
  header.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF171717" }
    };
    cell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" }
    };
    cell.alignment = { vertical: "middle", wrapText: true };
  });

  if (columnCount > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, sheet.rowCount), column: columnCount }
    };
  }

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber > 1 && rowNumber % 2 === 0) {
      row.eachCell((cell) => {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF5F5F5" }
        };
      });
    }
  });
}
