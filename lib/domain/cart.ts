import type { SizeSurchargeMap } from "@/lib/domain/catalog";
import {
  SERVER_MAX_JERSEYS_PER_ORDER_CEILING,
  validatePrintedName,
  validatePrintedNumber
} from "@/lib/domain/customization";
import { getSizeSurchargeThb } from "@/lib/domain/pricing";
import { isJerseySize, type JerseySize } from "@/lib/domain/sizes";

export const CART_STORAGE_KEY = "kinggallery.cart.v1";
export const CART_SCHEMA_VERSION = 2 as const;
const LEGACY_CART_SCHEMA_VERSION = 1 as const;

export type CartUniversityRef = {
  id: string;
  slug: string;
  nameTh: string;
  nameEn: string;
};

export type CartLine = {
  /** Deterministic key `${productId}:${size}` within its university cart. */
  lineId: string;
  productId: string;
  productName: string;
  color: string;
  collectionId: string;
  collectionSlug: string;
  collectionName: string;
  size: JerseySize;
  /**
   * Ordered list of stable physical-jersey identifiers belonging to this line.
   * `instanceIds.length` is always the authoritative line quantity.
   */
  instanceIds: string[];
  basePriceThb: number;
  sizeSurchargeThb: number;
  unitPriceThb: number;
  availableSizes: JerseySize[];
  sizeSurcharges: SizeSurchargeMap;
  coverImageUrl: string | null;
};

export type JerseyCustomizationDraft = {
  printedName: string;
  printedNumber: string;
};

/**
 * Independent cart bucket for a single university.
 * Always contains at least one line when present in `CartSnapshot.carts`.
 */
export type UniversityCart = {
  university: CartUniversityRef;
  lines: CartLine[];
  /** Keyed by stable `instanceId`. Never stores customer PII or payment data. */
  drafts: Record<string, JerseyCustomizationDraft>;
};

export type CartSnapshot = {
  version: typeof CART_SCHEMA_VERSION;
  /** Ordered list of non-empty university-specific carts (unique by university.id). */
  carts: UniversityCart[];
};

export type ExpandedJerseyInstance = {
  instanceId: string;
  /** 1-based position across the university order. */
  sequenceNumber: number;
  /** 1-based position within the same `(productId, size)` line. */
  lineSequenceNumber: number;
  lineQuantity: number;
  lineId: string;
  productId: string;
  productName: string;
  color: string;
  collectionId: string;
  collectionSlug: string;
  collectionName: string;
  size: JerseySize;
  basePriceThb: number;
  sizeSurchargeThb: number;
  unitPriceThb: number;
  availableSizes: JerseySize[];
  coverImageUrl: string | null;
  printedName: string;
  printedNumber: string;
};

export type AddToCartProductInput = {
  university: CartUniversityRef;
  collection: {
    id: string;
    slug: string;
    name: string;
  };
  product: {
    productId: string;
    name: string;
    color: string;
    basePriceThb: number;
    availableSizes: JerseySize[];
    coverImageUrl: string | null;
  };
  sizeSurcharges: SizeSurchargeMap;
  size: JerseySize;
  quantity: number;
};

export type CartQuantityCapCheck =
  | { ok: true }
  | {
      ok: false;
      reason: "business_cap" | "server_ceiling";
      limit: number;
      message: string;
    };

export const EMPTY_CART_SNAPSHOT: CartSnapshot = {
  version: CART_SCHEMA_VERSION,
  carts: []
};

export function buildCartLineId(productId: string, size: JerseySize): string {
  return `${productId}:${size}`;
}

export function createJerseyInstanceId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `j_${crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(36).slice(2, 11);
  return `j_${Date.now().toString(36)}_${rand}`;
}

export function getUniversityCartById(
  snapshot: CartSnapshot,
  universityId: string
): UniversityCart | null {
  return (
    snapshot.carts.find((entry) => entry.university.id === universityId) ?? null
  );
}

export function getUniversityCartBySlug(
  snapshot: CartSnapshot,
  universitySlug: string
): UniversityCart | null {
  const normalized = universitySlug.trim().toLowerCase();
  if (!normalized) return null;
  return (
    snapshot.carts.find(
      (entry) => entry.university.slug.trim().toLowerCase() === normalized
    ) ?? null
  );
}

export function getUniversityCartQuantity(
  cart: UniversityCart | null | undefined
): number {
  if (!cart) return 0;
  let total = 0;
  for (const line of cart.lines) {
    total += line.instanceIds.length;
  }
  return total;
}

export function getUniversityCartSubtotalThb(
  cart: UniversityCart | null | undefined
): number {
  if (!cart) return 0;
  let subtotal = 0;
  for (const line of cart.lines) {
    subtotal += line.instanceIds.length * line.unitPriceThb;
  }
  return subtotal;
}

export function getCartTotalQuantity(snapshot: CartSnapshot): number {
  let total = 0;
  for (const entry of snapshot.carts) {
    total += getUniversityCartQuantity(entry);
  }
  return total;
}

export function getCartMerchandiseSubtotalThb(snapshot: CartSnapshot): number {
  let subtotal = 0;
  for (const entry of snapshot.carts) {
    subtotal += getUniversityCartSubtotalThb(entry);
  }
  return subtotal;
}

export function checkOrderQuantityBounds(params: {
  nextTotalQuantity: number;
  maxOrderQuantity: number | null;
  serverMaxJerseys?: number;
}): CartQuantityCapCheck {
  const ceiling =
    params.serverMaxJerseys ?? SERVER_MAX_JERSEYS_PER_ORDER_CEILING;

  if (params.nextTotalQuantity > ceiling) {
    return {
      ok: false,
      reason: "server_ceiling",
      limit: ceiling,
      message: `คำสั่งซื้อขนาดใหญ่เกินขีดจำกัดของระบบต่อครั้ง (${ceiling} ตัว) กรุณาแยกคำสั่งซื้อหรือติดต่อทีมงานเพื่อดูแลออเดอร์กลุ่มโดยตรง`
    };
  }

  if (
    params.maxOrderQuantity !== null &&
    params.nextTotalQuantity > params.maxOrderQuantity
  ) {
    return {
      ok: false,
      reason: "business_cap",
      limit: params.maxOrderQuantity,
      message: `จำกัดจำนวนสั่งซื้อสูงสุด ${params.maxOrderQuantity} ตัวต่อคำสั่งซื้อ`
    };
  }

  return { ok: true };
}

function pruneOrphanDrafts(
  lines: readonly CartLine[],
  drafts: Readonly<Record<string, JerseyCustomizationDraft>>
): Record<string, JerseyCustomizationDraft> {
  const activeIds = new Set<string>();
  for (const line of lines) {
    for (const id of line.instanceIds) {
      activeIds.add(id);
    }
  }

  const nextDrafts: Record<string, JerseyCustomizationDraft> = {};
  for (const [instanceId, draft] of Object.entries(drafts)) {
    if (activeIds.has(instanceId)) {
      nextDrafts[instanceId] = draft;
    }
  }
  return nextDrafts;
}

function addItemToUniversityCart(
  current: UniversityCart | null,
  input: AddToCartProductInput
): UniversityCart {
  const addQty = Math.max(1, Math.floor(input.quantity));
  const newInstanceIds = Array.from({ length: addQty }, () =>
    createJerseyInstanceId()
  );

  const lineId = buildCartLineId(input.product.productId, input.size);
  const surcharge = getSizeSurchargeThb(input.size, input.sizeSurcharges);
  const unitPriceThb = input.product.basePriceThb + surcharge;

  const baseLines = current ? current.lines : [];
  const baseDrafts = current ? current.drafts : {};
  const existingIndex = baseLines.findIndex((line) => line.lineId === lineId);

  let nextLines: CartLine[];
  if (existingIndex >= 0) {
    nextLines = baseLines.map((line, index) =>
      index === existingIndex
        ? {
            ...line,
            productName: input.product.name,
            color: input.product.color,
            collectionId: input.collection.id,
            collectionSlug: input.collection.slug,
            collectionName: input.collection.name,
            basePriceThb: input.product.basePriceThb,
            sizeSurchargeThb: surcharge,
            unitPriceThb,
            availableSizes: input.product.availableSizes,
            sizeSurcharges: input.sizeSurcharges,
            coverImageUrl: input.product.coverImageUrl,
            instanceIds: [...line.instanceIds, ...newInstanceIds]
          }
        : line
    );
  } else {
    nextLines = [
      ...baseLines,
      {
        lineId,
        productId: input.product.productId,
        productName: input.product.name,
        color: input.product.color,
        collectionId: input.collection.id,
        collectionSlug: input.collection.slug,
        collectionName: input.collection.name,
        size: input.size,
        instanceIds: newInstanceIds,
        basePriceThb: input.product.basePriceThb,
        sizeSurchargeThb: surcharge,
        unitPriceThb,
        availableSizes: input.product.availableSizes,
        sizeSurcharges: input.sizeSurcharges,
        coverImageUrl: input.product.coverImageUrl
      }
    ];
  }

  return {
    university: input.university,
    lines: nextLines,
    drafts: pruneOrphanDrafts(nextLines, baseDrafts)
  };
}

/**
 * Adds `quantity` jerseys of `(productId, size)` into its university's
 * independent cart without affecting any other university's items or drafts.
 */
export function addItemToCartSnapshot(
  current: CartSnapshot,
  input: AddToCartProductInput
): CartSnapshot {
  const existingIndex = current.carts.findIndex(
    (entry) => entry.university.id === input.university.id
  );

  if (existingIndex >= 0) {
    const nextCarts = current.carts.map((entry, idx) =>
      idx === existingIndex ? addItemToUniversityCart(entry, input) : entry
    );
    return {
      version: CART_SCHEMA_VERSION,
      carts: nextCarts
    };
  }

  return {
    version: CART_SCHEMA_VERSION,
    carts: [...current.carts, addItemToUniversityCart(null, input)]
  };
}

/**
 * Updates the quantity of an existing cart line within a university cart.
 * - Increasing appends new stable instance IDs without touching existing drafts.
 * - Decreasing drops only the trailing instance IDs and their drafts.
 * - Setting `<= 0` removes the line and its drafts (and removes the university
 *   cart if it becomes empty).
 */
export function setCartLineQuantity(
  current: CartSnapshot,
  universityId: string,
  lineId: string,
  nextQuantity: number
): CartSnapshot {
  const qty = Math.floor(nextQuantity);
  if (qty <= 0) {
    return removeCartLine(current, universityId, lineId);
  }

  let changed = false;
  const nextCarts = current.carts.map((entry) => {
    if (entry.university.id !== universityId) {
      return entry;
    }

    const nextLines = entry.lines.map((line) => {
      if (line.lineId !== lineId) {
        return line;
      }
      const currentQty = line.instanceIds.length;
      if (qty === currentQty) {
        return line;
      }
      changed = true;
      if (qty < currentQty) {
        return {
          ...line,
          instanceIds: line.instanceIds.slice(0, qty)
        };
      }
      const added = Array.from({ length: qty - currentQty }, () =>
        createJerseyInstanceId()
      );
      return {
        ...line,
        instanceIds: [...line.instanceIds, ...added]
      };
    });

    if (!changed) {
      return entry;
    }

    return {
      ...entry,
      lines: nextLines,
      drafts: pruneOrphanDrafts(nextLines, entry.drafts)
    };
  });

  if (!changed) {
    return current;
  }

  return {
    version: CART_SCHEMA_VERSION,
    carts: nextCarts
  };
}

/**
 * Changes the selected size of a cart line while preserving every physical
 * jersey's `instanceId` and personalization draft. Merges cleanly if another
 * line for the same `(productId, nextSize)` already exists in that university.
 */
export function changeCartLineSize(
  current: CartSnapshot,
  universityId: string,
  lineId: string,
  nextSize: JerseySize
): CartSnapshot {
  let changed = false;

  const nextCarts = current.carts.map((entry) => {
    if (entry.university.id !== universityId) {
      return entry;
    }

    const sourceLine = entry.lines.find((line) => line.lineId === lineId);
    if (
      !sourceLine ||
      sourceLine.size === nextSize ||
      !sourceLine.availableSizes.includes(nextSize)
    ) {
      return entry;
    }

    changed = true;
    const targetLineId = buildCartLineId(sourceLine.productId, nextSize);
    const surcharge = getSizeSurchargeThb(nextSize, sourceLine.sizeSurcharges);
    const unitPriceThb = sourceLine.basePriceThb + surcharge;
    const targetExists = entry.lines.some(
      (line) => line.lineId === targetLineId
    );

    const nextLines = targetExists
      ? entry.lines
          .filter((line) => line.lineId !== lineId)
          .map((line) =>
            line.lineId === targetLineId
              ? {
                  ...line,
                  sizeSurchargeThb: surcharge,
                  unitPriceThb,
                  instanceIds: [...line.instanceIds, ...sourceLine.instanceIds]
                }
              : line
          )
      : entry.lines.map((line) =>
          line.lineId === lineId
            ? {
                ...line,
                lineId: targetLineId,
                size: nextSize,
                sizeSurchargeThb: surcharge,
                unitPriceThb
              }
            : line
        );

    return {
      ...entry,
      lines: nextLines,
      drafts: pruneOrphanDrafts(nextLines, entry.drafts)
    };
  });

  if (!changed) {
    return current;
  }

  return {
    version: CART_SCHEMA_VERSION,
    carts: nextCarts
  };
}

export function removeCartLine(
  current: CartSnapshot,
  universityId: string,
  lineId: string
): CartSnapshot {
  const nextCarts: UniversityCart[] = [];
  let changed = false;

  for (const entry of current.carts) {
    if (entry.university.id !== universityId) {
      nextCarts.push(entry);
      continue;
    }
    const nextLines = entry.lines.filter((line) => line.lineId !== lineId);
    if (nextLines.length !== entry.lines.length) {
      changed = true;
    }
    if (nextLines.length > 0) {
      nextCarts.push({
        ...entry,
        lines: nextLines,
        drafts: pruneOrphanDrafts(nextLines, entry.drafts)
      });
    }
  }

  if (!changed) {
    return current;
  }

  return nextCarts.length > 0
    ? { version: CART_SCHEMA_VERSION, carts: nextCarts }
    : EMPTY_CART_SNAPSHOT;
}

export function clearUniversityFromCart(
  current: CartSnapshot,
  universityId: string
): CartSnapshot {
  const nextCarts = current.carts.filter(
    (entry) => entry.university.id !== universityId
  );
  if (nextCarts.length === current.carts.length) {
    return current;
  }
  return nextCarts.length > 0
    ? { version: CART_SCHEMA_VERSION, carts: nextCarts }
    : EMPTY_CART_SNAPSHOT;
}

export function updateCustomizationDraft(
  current: CartSnapshot,
  universityId: string,
  instanceId: string,
  patch: Partial<JerseyCustomizationDraft>
): CartSnapshot {
  let changed = false;

  const nextCarts = current.carts.map((entry) => {
    if (entry.university.id !== universityId) {
      return entry;
    }
    const exists = entry.lines.some((line) =>
      line.instanceIds.includes(instanceId)
    );
    if (!exists) {
      return entry;
    }

    changed = true;
    const prev = entry.drafts[instanceId] ?? {
      printedName: "",
      printedNumber: ""
    };

    return {
      ...entry,
      drafts: {
        ...entry.drafts,
        [instanceId]: {
          printedName:
            patch.printedName !== undefined
              ? patch.printedName
              : prev.printedName,
          printedNumber:
            patch.printedNumber !== undefined
              ? patch.printedNumber
              : prev.printedNumber
        }
      }
    };
  });

  if (!changed) {
    return current;
  }

  return {
    version: CART_SCHEMA_VERSION,
    carts: nextCarts
  };
}

/**
 * Expands grouped cart lines of a single university cart into deterministic
 * individual jersey instances for the Jersey Customization step
 * (`1 row = 1 physical jersey`).
 */
export function expandUniversityCartToJerseyInstances(
  cart: UniversityCart | null | undefined
): ExpandedJerseyInstance[] {
  if (!cart) return [];
  const instances: ExpandedJerseyInstance[] = [];
  let sequenceNumber = 0;

  for (const line of cart.lines) {
    const lineQuantity = line.instanceIds.length;
    line.instanceIds.forEach((instanceId, idx) => {
      sequenceNumber += 1;
      const draft = cart.drafts[instanceId];
      instances.push({
        instanceId,
        sequenceNumber,
        lineSequenceNumber: idx + 1,
        lineQuantity,
        lineId: line.lineId,
        productId: line.productId,
        productName: line.productName,
        color: line.color,
        collectionId: line.collectionId,
        collectionSlug: line.collectionSlug,
        collectionName: line.collectionName,
        size: line.size,
        basePriceThb: line.basePriceThb,
        sizeSurchargeThb: line.sizeSurchargeThb,
        unitPriceThb: line.unitPriceThb,
        availableSizes: line.availableSizes,
        coverImageUrl: line.coverImageUrl,
        printedName: draft?.printedName ?? "",
        printedNumber: draft?.printedNumber ?? ""
      });
    });
  }

  return instances;
}

export function areAllUniversityJerseyDraftsValid(
  cart: UniversityCart | null | undefined
): boolean {
  const instances = expandUniversityCartToJerseyInstances(cart);
  if (instances.length === 0) {
    return false;
  }
  return instances.every(
    (item) =>
      validatePrintedName(item.printedName).ok &&
      validatePrintedNumber(item.printedNumber).ok
  );
}

// ── Defensive localStorage parsing & lossless v1 -> v2 migration ────────────

function isSafeNonNegInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isSafePosInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

const CANONICAL_SIZES_FOR_SURCHARGE = [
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

function parseUniversityCartRecord(
  record: Record<string, unknown>,
  globalSeenInstances: Set<string>
): UniversityCart | null {
  const uniRaw = record.university as Record<string, unknown> | null;
  if (
    !uniRaw ||
    typeof uniRaw.id !== "string" ||
    !uniRaw.id.trim() ||
    typeof uniRaw.slug !== "string" ||
    !uniRaw.slug.trim() ||
    typeof uniRaw.nameTh !== "string" ||
    typeof uniRaw.nameEn !== "string"
  ) {
    return null;
  }

  const university: CartUniversityRef = {
    id: uniRaw.id,
    slug: uniRaw.slug,
    nameTh: uniRaw.nameTh,
    nameEn: uniRaw.nameEn
  };

  if (!Array.isArray(record.lines)) {
    return null;
  }

  const localSeenInstances = new Set<string>();
  const lineMap = new Map<string, CartLine>();

  for (const item of record.lines) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.productId !== "string" ||
      typeof rec.productName !== "string" ||
      typeof rec.color !== "string" ||
      typeof rec.collectionId !== "string" ||
      typeof rec.collectionSlug !== "string" ||
      typeof rec.collectionName !== "string" ||
      typeof rec.size !== "string" ||
      !isJerseySize(rec.size) ||
      !isSafePosInt(rec.basePriceThb) ||
      !isSafeNonNegInt(rec.sizeSurchargeThb) ||
      !Array.isArray(rec.instanceIds)
    ) {
      continue;
    }

    const instanceIds = rec.instanceIds.filter((id): id is string => {
      if (typeof id !== "string" || id.length === 0 || id.length > 80) {
        return false;
      }
      if (globalSeenInstances.has(id)) {
        return false;
      }
      globalSeenInstances.add(id);
      localSeenInstances.add(id);
      return true;
    });

    if (instanceIds.length === 0) {
      continue;
    }

    const availableSizes = Array.isArray(rec.availableSizes)
      ? rec.availableSizes.filter(
          (s): s is JerseySize => typeof s === "string" && isJerseySize(s)
        )
      : [rec.size];

    const rawSurcharges =
      rec.sizeSurcharges && typeof rec.sizeSurcharges === "object"
        ? (rec.sizeSurcharges as Record<string, unknown>)
        : {};
    const sizeSurcharges = Object.fromEntries(
      CANONICAL_SIZES_FOR_SURCHARGE.map((sz) => [
        sz,
        isSafeNonNegInt(rawSurcharges[sz]) ? rawSurcharges[sz] : 0
      ])
    ) as SizeSurchargeMap;

    const unitPriceThb = rec.basePriceThb + rec.sizeSurchargeThb;
    if (!Number.isSafeInteger(unitPriceThb)) {
      continue;
    }

    const lineId = buildCartLineId(rec.productId, rec.size);
    const existingLine = lineMap.get(lineId);
    if (existingLine) {
      lineMap.set(lineId, {
        ...existingLine,
        instanceIds: [...existingLine.instanceIds, ...instanceIds]
      });
    } else {
      lineMap.set(lineId, {
        lineId,
        productId: rec.productId,
        productName: rec.productName,
        color: rec.color,
        collectionId: rec.collectionId,
        collectionSlug: rec.collectionSlug,
        collectionName: rec.collectionName,
        size: rec.size,
        instanceIds,
        basePriceThb: rec.basePriceThb,
        sizeSurchargeThb: rec.sizeSurchargeThb,
        unitPriceThb,
        availableSizes: availableSizes.length > 0 ? availableSizes : [rec.size],
        sizeSurcharges,
        coverImageUrl:
          typeof rec.coverImageUrl === "string" ? rec.coverImageUrl : null
      });
    }
  }

  const lines = Array.from(lineMap.values());
  if (lines.length === 0) {
    return null;
  }

  const rawDrafts =
    record.drafts && typeof record.drafts === "object"
      ? (record.drafts as Record<string, unknown>)
      : {};
  const drafts: Record<string, JerseyCustomizationDraft> = {};
  for (const [instanceId, value] of Object.entries(rawDrafts)) {
    if (
      !localSeenInstances.has(instanceId) ||
      !value ||
      typeof value !== "object"
    ) {
      continue;
    }
    const d = value as Record<string, unknown>;
    drafts[instanceId] = {
      printedName:
        typeof d.printedName === "string" ? d.printedName.slice(0, 64) : "",
      printedNumber:
        typeof d.printedNumber === "string"
          ? d.printedNumber.slice(0, 256)
          : ""
    };
  }

  return {
    university,
    lines,
    drafts: pruneOrphanDrafts(lines, drafts)
  };
}

export type ParsedStoredCartResult = {
  snapshot: CartSnapshot;
  migratedFromLegacy: boolean;
};

/**
 * Parses persisted cart JSON defensively, supporting both:
 * - v2 multi-university buckets (`{ version: 2, carts: [...] }`)
 * - legacy v1 single-university format (`{ version: 1, university, lines, drafts }`)
 *   migrated losslessly into v2 without dropping items or customization drafts.
 */
export function parseStoredCartWithMigration(
  raw: string | null
): ParsedStoredCartResult {
  if (!raw) {
    return { snapshot: EMPTY_CART_SNAPSHOT, migratedFromLegacy: false };
  }

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") {
      return { snapshot: EMPTY_CART_SNAPSHOT, migratedFromLegacy: false };
    }

    const globalSeenInstances = new Set<string>();

    // Legacy v1 single-university migration
    if (parsed.version === LEGACY_CART_SCHEMA_VERSION) {
      const migrated = parseUniversityCartRecord(parsed, globalSeenInstances);
      if (!migrated) {
        return { snapshot: EMPTY_CART_SNAPSHOT, migratedFromLegacy: false };
      }
      return {
        snapshot: {
          version: CART_SCHEMA_VERSION,
          carts: [migrated]
        },
        migratedFromLegacy: true
      };
    }

    // Current v2 multi-university schema
    if (parsed.version === CART_SCHEMA_VERSION && Array.isArray(parsed.carts)) {
      const byUniversityId = new Map<string, UniversityCart>();

      for (const entry of parsed.carts) {
        if (!entry || typeof entry !== "object") continue;
        const parsedEntry = parseUniversityCartRecord(
          entry as Record<string, unknown>,
          globalSeenInstances
        );
        if (!parsedEntry) continue;

        const existing = byUniversityId.get(parsedEntry.university.id);
        if (!existing) {
          byUniversityId.set(parsedEntry.university.id, parsedEntry);
        } else {
          // Defensive merge if duplicate university buckets ever appear in raw storage.
          const mergedLines = new Map<string, CartLine>(
            existing.lines.map((l) => [l.lineId, l])
          );
          for (const line of parsedEntry.lines) {
            const match = mergedLines.get(line.lineId);
            if (match) {
              mergedLines.set(line.lineId, {
                ...match,
                instanceIds: [...match.instanceIds, ...line.instanceIds]
              });
            } else {
              mergedLines.set(line.lineId, line);
            }
          }
          const lines = Array.from(mergedLines.values());
          byUniversityId.set(parsedEntry.university.id, {
            university: parsedEntry.university,
            lines,
            drafts: pruneOrphanDrafts(lines, {
              ...existing.drafts,
              ...parsedEntry.drafts
            })
          });
        }
      }

      const carts = Array.from(byUniversityId.values());
      return {
        snapshot:
          carts.length > 0
            ? { version: CART_SCHEMA_VERSION, carts }
            : EMPTY_CART_SNAPSHOT,
        migratedFromLegacy: false
      };
    }

    return { snapshot: EMPTY_CART_SNAPSHOT, migratedFromLegacy: false };
  } catch {
    return { snapshot: EMPTY_CART_SNAPSHOT, migratedFromLegacy: false };
  }
}

export function parseStoredCartSnapshot(raw: string | null): CartSnapshot {
  return parseStoredCartWithMigration(raw).snapshot;
}
