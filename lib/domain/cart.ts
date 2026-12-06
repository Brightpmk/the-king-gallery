import type { SizeSurchargeMap } from "@/lib/domain/catalog";
import {
  SERVER_MAX_JERSEYS_PER_ORDER_CEILING,
  validatePrintedName,
  validatePrintedNumber
} from "@/lib/domain/customization";
import { getSizeSurchargeThb } from "@/lib/domain/pricing";
import { isJerseySize, type JerseySize } from "@/lib/domain/sizes";

export const CART_STORAGE_KEY = "kinggallery.cart.v1";
export const CART_SCHEMA_VERSION = 1 as const;

export type CartUniversityRef = {
  id: string;
  slug: string;
  nameTh: string;
  nameEn: string;
};

export type CartLine = {
  /** Deterministic key `${productId}:${size}` within the active university. */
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

export type CartSnapshot = {
  version: typeof CART_SCHEMA_VERSION;
  university: CartUniversityRef | null;
  lines: CartLine[];
  /** Keyed by stable `instanceId`. Never stores customer PII or payment data. */
  drafts: Record<string, JerseyCustomizationDraft>;
};

export type ExpandedJerseyInstance = {
  instanceId: string;
  /** 1-based position across the entire order. */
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
  university: null,
  lines: [],
  drafts: {}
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

export function getCartTotalQuantity(snapshot: CartSnapshot): number {
  let total = 0;
  for (const line of snapshot.lines) {
    total += line.instanceIds.length;
  }
  return total;
}

export function getCartMerchandiseSubtotalThb(snapshot: CartSnapshot): number {
  let subtotal = 0;
  for (const line of snapshot.lines) {
    subtotal += line.instanceIds.length * line.unitPriceThb;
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

/**
 * Checks whether adding an item from `targetUniversityId` requires explicit
 * user confirmation to clear the existing cross-university cart.
 */
export function hasUniversityConflict(
  snapshot: CartSnapshot,
  targetUniversityId: string
): boolean {
  if (snapshot.lines.length === 0 || !snapshot.university) {
    return false;
  }
  return snapshot.university.id !== targetUniversityId;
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

/**
 * Adds `quantity` jerseys of `(productId, size)` to the cart.
 * Assumes caller has already checked `hasUniversityConflict`; if the cart was
 * empty, binds the cart to `input.university`.
 */
export function addItemToCartSnapshot(
  current: CartSnapshot,
  input: AddToCartProductInput
): CartSnapshot {
  const addQty = Math.max(1, Math.floor(input.quantity));
  const newInstanceIds = Array.from({ length: addQty }, () =>
    createJerseyInstanceId()
  );

  const lineId = buildCartLineId(input.product.productId, input.size);
  const surcharge = getSizeSurchargeThb(input.size, input.sizeSurcharges);
  const unitPriceThb = input.product.basePriceThb + surcharge;

  const baseSnapshot =
    current.lines.length === 0 ||
    !current.university ||
    current.university.id !== input.university.id
      ? {
          version: CART_SCHEMA_VERSION,
          university: input.university,
          lines: [] as CartLine[],
          drafts: {} as Record<string, JerseyCustomizationDraft>
        }
      : current;

  const existingIndex = baseSnapshot.lines.findIndex(
    (line) => line.lineId === lineId
  );

  let nextLines: CartLine[];
  if (existingIndex >= 0) {
    nextLines = baseSnapshot.lines.map((line, index) =>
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
      ...baseSnapshot.lines,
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
    version: CART_SCHEMA_VERSION,
    university: input.university,
    lines: nextLines,
    drafts: pruneOrphanDrafts(nextLines, baseSnapshot.drafts)
  };
}

/**
 * Updates the quantity of an existing cart line.
 * - Increasing appends new stable instance IDs without touching existing drafts.
 * - Decreasing drops only the trailing instance IDs and their drafts.
 * - Setting `<= 0` removes the line and its drafts.
 */
export function setCartLineQuantity(
  current: CartSnapshot,
  lineId: string,
  nextQuantity: number
): CartSnapshot {
  const qty = Math.floor(nextQuantity);
  if (qty <= 0) {
    return removeCartLine(current, lineId);
  }

  const nextLines = current.lines.map((line) => {
    if (line.lineId !== lineId) {
      return line;
    }
    const currentQty = line.instanceIds.length;
    if (qty === currentQty) {
      return line;
    }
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

  return {
    version: CART_SCHEMA_VERSION,
    university: nextLines.length > 0 ? current.university : null,
    lines: nextLines,
    drafts: pruneOrphanDrafts(nextLines, current.drafts)
  };
}

/**
 * Changes the selected size of a cart line while preserving every physical
 * jersey's `instanceId` and personalization draft. Merges cleanly if another
 * line for the same `(productId, nextSize)` already exists.
 */
export function changeCartLineSize(
  current: CartSnapshot,
  lineId: string,
  nextSize: JerseySize
): CartSnapshot {
  const sourceLine = current.lines.find((line) => line.lineId === lineId);
  if (
    !sourceLine ||
    sourceLine.size === nextSize ||
    !sourceLine.availableSizes.includes(nextSize)
  ) {
    return current;
  }

  const targetLineId = buildCartLineId(sourceLine.productId, nextSize);
  const surcharge = getSizeSurchargeThb(nextSize, sourceLine.sizeSurcharges);
  const unitPriceThb = sourceLine.basePriceThb + surcharge;

  const targetExists = current.lines.some(
    (line) => line.lineId === targetLineId
  );

  let nextLines: CartLine[];
  if (targetExists) {
    nextLines = current.lines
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
      );
  } else {
    nextLines = current.lines.map((line) =>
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
  }

  return {
    version: CART_SCHEMA_VERSION,
    university: current.university,
    lines: nextLines,
    drafts: pruneOrphanDrafts(nextLines, current.drafts)
  };
}

export function removeCartLine(
  current: CartSnapshot,
  lineId: string
): CartSnapshot {
  const nextLines = current.lines.filter((line) => line.lineId !== lineId);
  if (nextLines.length === 0) {
    return EMPTY_CART_SNAPSHOT;
  }
  return {
    version: CART_SCHEMA_VERSION,
    university: current.university,
    lines: nextLines,
    drafts: pruneOrphanDrafts(nextLines, current.drafts)
  };
}

export function updateCustomizationDraft(
  current: CartSnapshot,
  instanceId: string,
  patch: Partial<JerseyCustomizationDraft>
): CartSnapshot {
  const exists = current.lines.some((line) =>
    line.instanceIds.includes(instanceId)
  );
  if (!exists) {
    return current;
  }

  const prev = current.drafts[instanceId] ?? {
    printedName: "",
    printedNumber: ""
  };
  return {
    ...current,
    drafts: {
      ...current.drafts,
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
}

/**
 * Expands grouped cart lines into deterministic individual jersey instances
 * for the Jersey Customization step (`1 row = 1 physical jersey`).
 */
export function expandCartToJerseyInstances(
  snapshot: CartSnapshot
): ExpandedJerseyInstance[] {
  const instances: ExpandedJerseyInstance[] = [];
  let sequenceNumber = 0;

  for (const line of snapshot.lines) {
    const lineQuantity = line.instanceIds.length;
    line.instanceIds.forEach((instanceId, idx) => {
      sequenceNumber += 1;
      const draft = snapshot.drafts[instanceId];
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
        printedName: draft?.printedName ?? "",
        printedNumber: draft?.printedNumber ?? ""
      });
    });
  }

  return instances;
}

export function areAllJerseyDraftsValid(snapshot: CartSnapshot): boolean {
  const instances = expandCartToJerseyInstances(snapshot);
  if (instances.length === 0) {
    return false;
  }
  return instances.every(
    (item) =>
      validatePrintedName(item.printedName).ok &&
      validatePrintedNumber(item.printedNumber).ok
  );
}

// ── Defensive localStorage parsing ──────────────────────────────────────────

function isSafeNonNegInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isSafePosInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function parseStoredCartSnapshot(raw: string | null): CartSnapshot {
  if (!raw) {
    return EMPTY_CART_SNAPSHOT;
  }

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || parsed.version !== CART_SCHEMA_VERSION) {
      return EMPTY_CART_SNAPSHOT;
    }

    const uniRaw = parsed.university as Record<string, unknown> | null;
    if (
      !uniRaw ||
      typeof uniRaw.id !== "string" ||
      typeof uniRaw.slug !== "string" ||
      typeof uniRaw.nameTh !== "string" ||
      typeof uniRaw.nameEn !== "string"
    ) {
      return EMPTY_CART_SNAPSHOT;
    }

    const university: CartUniversityRef = {
      id: uniRaw.id,
      slug: uniRaw.slug,
      nameTh: uniRaw.nameTh,
      nameEn: uniRaw.nameEn
    };

    if (!Array.isArray(parsed.lines)) {
      return EMPTY_CART_SNAPSHOT;
    }

    const seenInstances = new Set<string>();
    const lines: CartLine[] = [];

    for (const item of parsed.lines) {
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

      const instanceIds = rec.instanceIds.filter(
        (id): id is string =>
          typeof id === "string" &&
          id.length > 0 &&
          id.length <= 80 &&
          !seenInstances.has(id) &&
          Boolean(seenInstances.add(id))
      );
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
        (["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "6XL", "7XL", "8XL", "9XL", "10XL"] as const).map(
          (sz) => [
            sz,
            isSafeNonNegInt(rawSurcharges[sz]) ? rawSurcharges[sz] : 0
          ]
        )
      ) as SizeSurchargeMap;

      const unitPriceThb = rec.basePriceThb + rec.sizeSurchargeThb;
      if (!Number.isSafeInteger(unitPriceThb)) {
        continue;
      }

      lines.push({
        lineId: buildCartLineId(rec.productId, rec.size),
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

    if (lines.length === 0) {
      return EMPTY_CART_SNAPSHOT;
    }

    const rawDrafts =
      parsed.drafts && typeof parsed.drafts === "object"
        ? (parsed.drafts as Record<string, unknown>)
        : {};
    const drafts: Record<string, JerseyCustomizationDraft> = {};
    for (const [instanceId, value] of Object.entries(rawDrafts)) {
      if (!seenInstances.has(instanceId) || !value || typeof value !== "object") {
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
      version: CART_SCHEMA_VERSION,
      university,
      lines,
      drafts: pruneOrphanDrafts(lines, drafts)
    };
  } catch {
    return EMPTY_CART_SNAPSHOT;
  }
}
