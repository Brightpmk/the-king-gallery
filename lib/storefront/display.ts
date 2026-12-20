/**
 * Display helpers for catalog text. Product names are entered by staff and are
 * often typed in capitals ("JET BLACK JERSEY"); the flagship storefront sets
 * them in sentence-style title case so the type, not the shouting, carries the
 * brand. Mixed-case and Thai text is left untouched.
 */
export function displayTitle(value: string): string {
  const trimmed = value.trim();
  const hasLowercase = trimmed !== trimmed.toUpperCase();
  if (hasLowercase) {
    return trimmed;
  }
  return trimmed
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_, boundary: string, letter: string) =>
      `${boundary}${letter.toUpperCase()}`
    );
}

export function pieceCountLabel(count: number): string {
  return count === 1 ? "1 piece" : `${count} pieces`;
}
