/**
 * Canonical jersey size scale supported across The King-Gallery catalog.
 *
 * Products select an active subset of these sizes; per-size surcharges and
 * size charts are configured at the collection level in Phase 2+.
 */
export const JERSEY_SIZES = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "2XL",
  "3XL",
  "4XL",
  "5XL",
  "6XL",
  "7XL",
  "8XL",
  "9XL",
  "10XL"
] as const;

export type JerseySize = (typeof JERSEY_SIZES)[number];

const jerseySizeSet = new Set<string>(JERSEY_SIZES);

export function isJerseySize(value: string): value is JerseySize {
  return jerseySizeSet.has(value);
}
