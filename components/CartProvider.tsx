"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode
} from "react";
import {
  CART_STORAGE_KEY,
  EMPTY_CART_SNAPSHOT,
  addItemToCartSnapshot,
  changeCartLineSize,
  getCartMerchandiseSubtotalThb,
  getCartTotalQuantity,
  hasUniversityConflict,
  parseStoredCartSnapshot,
  removeCartLine,
  setCartLineQuantity,
  updateCustomizationDraft,
  type AddToCartProductInput,
  type CartLine,
  type CartSnapshot,
  type JerseyCustomizationDraft
} from "@/lib/domain/cart";
import { getSizeSurchargeThb } from "@/lib/domain/pricing";
import type { JerseySize } from "@/lib/domain/sizes";
import type { StoreCartProductStatus } from "@/lib/storefront/types";

type ClientStoreState = {
  hydrated: boolean;
  cart: CartSnapshot;
};

const SERVER_STATE: ClientStoreState = {
  hydrated: false,
  cart: EMPTY_CART_SNAPSHOT
};

let clientState: ClientStoreState | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function getClientState(): ClientStoreState {
  if (typeof window === "undefined") {
    return SERVER_STATE;
  }
  if (!clientState) {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(CART_STORAGE_KEY);
    } catch {
      raw = null;
    }
    clientState = {
      hydrated: true,
      cart: parseStoredCartSnapshot(raw)
    };
  }
  return clientState;
}

function getServerState(): ClientStoreState {
  return SERVER_STATE;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CART_STORAGE_KEY) {
      let raw: string | null = null;
      try {
        raw = window.localStorage.getItem(CART_STORAGE_KEY);
      } catch {
        raw = null;
      }
      clientState = {
        hydrated: true,
        cart: parseStoredCartSnapshot(raw)
      };
      notifyListeners();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }

  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function commitCart(nextCart: CartSnapshot): void {
  clientState = {
    hydrated: true,
    cart: nextCart
  };

  if (typeof window !== "undefined") {
    try {
      if (nextCart.lines.length === 0) {
        window.localStorage.removeItem(CART_STORAGE_KEY);
      } else {
        window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(nextCart));
      }
    } catch {
      // Private browsing or storage quota exhaustion never breaks in-memory shopping.
    }
  }

  notifyListeners();
}

export type CartContextValue = {
  hydrated: boolean;
  cart: CartSnapshot;
  totalQuantity: number;
  merchandiseSubtotalThb: number;
  checkUniversityConflict: (targetUniversityId: string) => boolean;
  addItem: (
    input: AddToCartProductInput,
    options?: { replaceCrossUniversityCart?: boolean }
  ) => { status: "added" } | { status: "university_conflict" };
  updateQuantity: (lineId: string, nextQuantity: number) => void;
  updateSize: (lineId: string, nextSize: JerseySize) => void;
  removeLine: (lineId: string) => void;
  updateDraft: (
    instanceId: string,
    patch: Partial<JerseyCustomizationDraft>
  ) => void;
  syncCatalogSnapshots: (
    statuses: Record<string, StoreCartProductStatus>
  ) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const store = useSyncExternalStore(subscribe, getClientState, getServerState);

  const checkUniversityConflict = useCallback((targetUniversityId: string) => {
    return hasUniversityConflict(getClientState().cart, targetUniversityId);
  }, []);

  const addItem = useCallback(
    (
      input: AddToCartProductInput,
      options?: { replaceCrossUniversityCart?: boolean }
    ): { status: "added" } | { status: "university_conflict" } => {
      const latest = getClientState().cart;
      if (
        hasUniversityConflict(latest, input.university.id) &&
        !options?.replaceCrossUniversityCart
      ) {
        return { status: "university_conflict" };
      }

      const source = options?.replaceCrossUniversityCart
        ? EMPTY_CART_SNAPSHOT
        : latest;
      commitCart(addItemToCartSnapshot(source, input));
      return { status: "added" };
    },
    []
  );

  const updateQuantity = useCallback((lineId: string, nextQuantity: number) => {
    const latest = getClientState().cart;
    commitCart(setCartLineQuantity(latest, lineId, nextQuantity));
  }, []);

  const updateSize = useCallback((lineId: string, nextSize: JerseySize) => {
    const latest = getClientState().cart;
    commitCart(changeCartLineSize(latest, lineId, nextSize));
  }, []);

  const removeLine = useCallback((lineId: string) => {
    const latest = getClientState().cart;
    commitCart(removeCartLine(latest, lineId));
  }, []);

  const updateDraft = useCallback(
    (instanceId: string, patch: Partial<JerseyCustomizationDraft>) => {
      const latest = getClientState().cart;
      commitCart(updateCustomizationDraft(latest, instanceId, patch));
    },
    []
  );

  /**
   * Refreshes display names, prices, size surcharges, and available sizes from
   * authoritative catalog reads without dropping items or altering instance IDs,
   * so shoppers explicitly see updated prices or unavailable warnings.
   */
  const syncCatalogSnapshots = useCallback(
    (statuses: Record<string, StoreCartProductStatus>) => {
      const latest = getClientState().cart;
      if (latest.lines.length === 0) {
        return;
      }

      let changed = false;
      let nextUniversity = latest.university;

      const nextLines: CartLine[] = latest.lines.map((line) => {
        const live = statuses[line.productId];
        if (!live || live.status === "unavailable") {
          return line;
        }

        if (
          nextUniversity &&
          nextUniversity.id === live.university.id &&
          (nextUniversity.slug !== live.university.slug ||
            nextUniversity.nameEn !== live.university.nameEn ||
            nextUniversity.nameTh !== live.university.nameTh)
        ) {
          nextUniversity = live.university;
          changed = true;
        }

        const nextSurcharge = getSizeSurchargeThb(line.size, live.sizeSurcharges);
        const nextUnit = live.basePriceThb + nextSurcharge;

        if (
          line.productName !== live.name ||
          line.color !== live.color ||
          line.basePriceThb !== live.basePriceThb ||
          line.sizeSurchargeThb !== nextSurcharge ||
          line.unitPriceThb !== nextUnit ||
          line.coverImageUrl !== live.coverImageUrl ||
          line.collectionName !== live.collection.name ||
          line.collectionSlug !== live.collection.slug ||
          line.availableSizes.join(",") !== live.availableSizes.join(",")
        ) {
          changed = true;
          return {
            ...line,
            productName: live.name,
            color: live.color,
            collectionId: live.collection.id,
            collectionSlug: live.collection.slug,
            collectionName: live.collection.name,
            basePriceThb: live.basePriceThb,
            sizeSurchargeThb: nextSurcharge,
            unitPriceThb: nextUnit,
            availableSizes: live.availableSizes,
            sizeSurcharges: live.sizeSurcharges,
            coverImageUrl: live.coverImageUrl
          };
        }

        return line;
      });

      if (changed) {
        commitCart({
          ...latest,
          university: nextUniversity,
          lines: nextLines
        });
      }
    },
    []
  );

  const clearCart = useCallback(() => {
    commitCart(EMPTY_CART_SNAPSHOT);
  }, []);

  const totalQuantity = useMemo(
    () => getCartTotalQuantity(store.cart),
    [store.cart]
  );

  const merchandiseSubtotalThb = useMemo(
    () => getCartMerchandiseSubtotalThb(store.cart),
    [store.cart]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      hydrated: store.hydrated,
      cart: store.cart,
      totalQuantity,
      merchandiseSubtotalThb,
      checkUniversityConflict,
      addItem,
      updateQuantity,
      updateSize,
      removeLine,
      updateDraft,
      syncCatalogSnapshots,
      clearCart
    }),
    [
      store.hydrated,
      store.cart,
      totalQuantity,
      merchandiseSubtotalThb,
      checkUniversityConflict,
      addItem,
      updateQuantity,
      updateSize,
      removeLine,
      updateDraft,
      syncCatalogSnapshots,
      clearCart
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider.");
  }
  return context;
}
