/**
 * Resolves a restrained, true-to-garment swatch hex from a product's color and
 * title so colorway indicators stay honest even when a product has no photo yet
 * or has an inconsistent color field.
 */

type SwatchDescriptor = {
  hex: string;
  isLight: boolean;
};

const COLOR_MAP: ReadonlyArray<{
  pattern: RegExp;
  swatch: SwatchDescriptor;
}> = [
  { pattern: /\b(jet\s*black|obsidian|onyx|black|ดำ)\b/i, swatch: { hex: "#161616", isLight: false } },
  { pattern: /\b(deep\s*navy|midnight|navy|กรม|กรมท่า)\b/i, swatch: { hex: "#1C2942", isLight: false } },
  { pattern: /\b(off\s*white|ivory|cream|ecru|bone|ครีม|ออฟไวท์)\b/i, swatch: { hex: "#F0ECE1", isLight: true } },
  { pattern: /\b(pure\s*white|snow|white|ขาว)\b/i, swatch: { hex: "#FFFFFF", isLight: true } },
  { pattern: /\b(olive|sage|moss|khaki|เขียวขี้ม้า|โอลีฟ)\b/i, swatch: { hex: "#506043", isLight: false } },
  { pattern: /\b(forest|emerald|dark\s*green|green|เขียว)\b/i, swatch: { hex: "#214635", isLight: false } },
  { pattern: /\b(dusty\s*pink|blush|rose|pink|ชมพู)\b/i, swatch: { hex: "#DDBAC1", isLight: true } },
  { pattern: /\b(burgundy|maroon|wine|crimson|เลือดหมู)\b/i, swatch: { hex: "#5E202B", isLight: false } },
  { pattern: /\b(red|scarlet|แดง)\b/i, swatch: { hex: "#9E2A2B", isLight: false } },
  { pattern: /\b(sky|baby\s*blue|light\s*blue|ฟ้า)\b/i, swatch: { hex: "#9EC2DF", isLight: true } },
  { pattern: /\b(royal|cobalt|blue|น้ำเงิน)\b/i, swatch: { hex: "#234782", isLight: false } },
  { pattern: /\b(purple|violet|lavender|plum|ม่วง)\b/i, swatch: { hex: "#553C6E", isLight: false } },
  { pattern: /\b(charcoal|slate|graphite|เทาเข้ม)\b/i, swatch: { hex: "#424347", isLight: false } },
  { pattern: /\b(silver|ash|grey|gray|เทา)\b/i, swatch: { hex: "#A8A9AD", isLight: true } },
  { pattern: /\b(brown|espresso|chocolate|mocha|น้ำตาล)\b/i, swatch: { hex: "#543B2E", isLight: false } },
  { pattern: /\b(beige|sand|taupe|camel|เบจ)\b/i, swatch: { hex: "#CFC4B2", isLight: true } },
  { pattern: /\b(gold|amber|mustard|yellow|เหลือง|ทอง)\b/i, swatch: { hex: "#C59D47", isLight: true } },
  { pattern: /\b(orange|rust|terracotta|ส้ม)\b/i, swatch: { hex: "#BD5B32", isLight: false } }
];

const FALLBACK_SWATCH: SwatchDescriptor = { hex: "#D6D3CB", isLight: true };

/**
 * Inspects product name first when `preferName` is true (useful when an owner
 * duplicated a product and updated its name like "DEEP NAVY JERSEY" while
 * leaving the color field as a duplicate), otherwise checks color then name.
 */
export function resolveGarmentSwatch(
  color: string,
  name: string,
  options: { preferName?: boolean } = {}
): SwatchDescriptor {
  const first = options.preferName ? name : color;
  const second = options.preferName ? color : name;

  for (const entry of COLOR_MAP) {
    if (entry.pattern.test(first)) {
      return entry.swatch;
    }
  }
  for (const entry of COLOR_MAP) {
    if (entry.pattern.test(second)) {
      return entry.swatch;
    }
  }
  return FALLBACK_SWATCH;
}

function findMatchedColorPattern(text: string): RegExp | null {
  for (const entry of COLOR_MAP) {
    if (entry.pattern.test(text)) {
      return entry.pattern;
    }
  }
  return null;
}

/**
 * Returns a clean, accurate display label for the garment colour.
 * Uses the raw `color` field when consistent, but falls back to the colour
 * phrase in `name` when an admin duplicated a product and left a stale
 * `color` value (e.g. name "DEEP NAVY JERSEY" with stale color "JET BLACK").
 */
export function resolveDisplayColourLabel(
  color: string,
  name: string
): string {
  const cleanColor = formatEditorialTitle(color);
  const cleanName = formatEditorialTitle(name);
  if (!cleanColor) {
    return cleanName.replace(/\s+(jersey|shirt|polo|tee)$/i, "").trim() || cleanName;
  }

  const nameMatch = findMatchedColorPattern(cleanName);
  const colorMatch = findMatchedColorPattern(cleanColor);
  if (nameMatch && colorMatch && nameMatch !== colorMatch) {
    const stripped = cleanName
      .replace(/\s+(jersey|shirt|polo|tee)$/i, "")
      .trim();
    if (stripped) {
      return stripped;
    }
  }

  return cleanColor;
}

/**
 * Clean display title helper: converts shouting ALL-CAPS product titles like
 * "JET BLACK JERSEY" cleanly into editorial title case ("Jet Black Jersey")
 * while preserving acronyms/mixed-case titles untouched.
 */
export function formatEditorialTitle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  // Only normalize if the entire Latin text is uppercase (avoids mangling mixed case or Thai).
  const hasLowerLatin = /[a-z]/.test(trimmed);
  const hasUpperLatin = /[A-Z]/.test(trimmed);
  if (hasLowerLatin || !hasUpperLatin) {
    return trimmed;
  }
  return trimmed.replace(/[A-Z]+/g, (word) => {
    if (/^(XS|S|M|L|XL|\d+XL|KMUTT|KMITL|KMUTNB|THB)$/.test(word)) {
      return word;
    }
    return word.charAt(0) + word.slice(1).toLowerCase();
  });
}
