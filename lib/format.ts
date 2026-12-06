const THB_FORMATTER = new Intl.NumberFormat("th-TH", {
  maximumFractionDigits: 0
});

/** Formats an integer THB amount for display, e.g. `฿1,290`. */
export function formatThb(amount: number): string {
  return `฿${THB_FORMATTER.format(amount)}`;
}

/** Zero-padded two-digit editorial index, e.g. `01`. */
export function formatIndex(position: number): string {
  return String(position).padStart(2, "0");
}
