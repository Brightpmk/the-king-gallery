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
  clearUniversityFromCart,
  getCartMerchandiseSubtotalThb,
  getCartTotalQuantity,
  getUniversityCartById,
  getUniversityCartBySlug,
  parseStoredCartWithMigration,
  removeCartLine,
  setCartLineQuantity,
  updateCustomizationDraft,
  type AddToCartProductInput,
  type CartLine,
  type CartSnapshot,
  type JerseyCustomizationDraft,
  type UniversityCart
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

function readAndMigrateFromStorage(): CartSnapshot {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(CART_STORAGE_KEY);
  } catch {
    raw = null;
  }

  const { snapshot, migratedFromLegacy } = parseStoredCartWithMigration(raw);

  // Persist upgraded v2 payload back cleanly so all tabs share the migrated format.
  if (migratedFromLegacy && snapshot.carts.length > 0) {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Never fail in private browsing / quota limits.
    }
  }

  return snapshot;
}

function getClientState(): ClientStoreState {
  if (typeof window === "undefined") {
    return SERVER_STATE;
  }
  if (!clientState) {
    clientState = {
      hydrated: true,
      cart: readAndMigrateFromStorage()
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
      clientState = {
        hydrated: true,
        cart: readAndMigrateFromStorage()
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
      if (nextCart.carts.length === 0) {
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
  universityCarts: UniversityCart[];
  /** Combined item count across all university carts (for header Bag badge). */
  totalQuantity: number;
  merchandiseSubtotalThb: number;
  getUniversityCart: (universityId: string) => UniversityCart | null;
  getUniversityCartBySlug: (universitySlug: string) => UniversityCart | null;
  addItem: (input: AddToCartProductInput) => void;
  updateQuantity: (
    universityId: string,
    lineId: string,
    nextQuantity: number
  ) => void;
  updateSize: (
    universityId: string,
    lineId: string,
    nextSize: JerseySize
  ) => void;
  removeLine: (universityId: string, lineId: string) => void;
  updateDraft: (
    universityId: string,
    instanceId: string,
    patch: Partial<JerseyCustomizationDraft>
  ) => void;
  syncCatalogSnapshots: (
    statuses: Record<string, StoreCartProductStatus>
  ) => void;
  clearUniversityCart: (universityId: string) => void;
  clearAllCarts: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const store = useSyncExternalStore(subscribe, getClientState, getServerState);

  const getUniversityCart = useCallback((universityId: string) => {
    return getUniversityCartById(getClientState().cart, universityId);
  }, []);

  const getUniversityCartSlug = useCallback((universitySlug: string) => {
    return getUniversityCartBySlug(getClientState().cart, universitySlug);
  }, []);

  const addItem = useCallback((input: AddToCartProductInput) => {
    const latest = getClientState().cart;
    commitCart(addItemToCartSnapshot(latest, input));
  }, []);

  const updateQuantity = useCallback(
    (universityId: string, lineId: string, nextQuantity: number) => {
      const latest = getClientState().cart;
      commitCart(
        setCartLineQuantity(latest, universityId, lineId, nextQuantity)
      );
    },
    []
  );

  const updateSize = useCallback(
    (universityId: string, lineId: string, nextSize: JerseySize) => {
      const latest = getClientState().cart;
      commitCart(changeCartLineSize(latest, universityId, lineId, nextSize));
    },
    []
  );

  const removeLine = useCallback((universityId: string, lineId: string) => {
    const latest = getClientState().cart;
    commitCart(removeCartLine(latest, universityId, lineId));
  }, []);

  const updateDraft = useCallback(
    (
      universityId: string,
      instanceId: string,
      patch: Partial<JerseyCustomizationDraft>
    ) => {
      const latest = getClientState().cart;
      commitCart(
        updateCustomizationDraft(latest, universityId, instanceId, patch)
      );
    },
    []
  );

  /**
   * Refreshes display names, prices, size surcharges, and available sizes from
   * authoritative catalog reads across all university carts without dropping
   * items or altering instance IDs, so shoppers explicitly see updated prices
   * or unavailable warnings.
   */
  const syncCatalogSnapshots = useCallback(
    (statuses: Record<string, StoreCartProductStatus>) => {
      const latest = getClientState().cart;
      if (latest.carts.length === 0) {
        return;
      }

      let changed = false;

      const nextCarts: UniversityCart[] = latest.carts.map((entry) => {
        let nextUniversity = entry.university;
        let entryChanged = false;

        const nextLines: CartLine[] = entry.lines.map((line) => {
          const live = statuses[line.productId];
          if (!live || live.status === "unavailable") {
            return line;
          }

          if (
            nextUniversity.id === live.university.id &&
            (nextUniversity.slug !== live.university.slug ||
              nextUniversity.nameEn !== live.university.nameEn ||
              nextUniversity.nameTh !== live.university.nameTh)
          ) {
            nextUniversity = live.university;
            entryChanged = true;
          }

          const nextSurcharge = getSizeSurchargeThb(
            line.size,
            live.sizeSurcharges
          );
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
            entryChanged = true;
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

        if (!entryChanged) {
          return entry;
        }

        changed = true;
        return {
          ...entry,
          university: nextUniversity,
          lines: nextLines
        };
      });

      if (changed) {
        commitCart({
          ...latest,
          carts: nextCarts
        });
      }
    },
    []
  );

  const clearUniversityCart = useCallback((universityId: string) => {
    const latest = getClientState().cart;
    commitCart(clearUniversityFromCart(latest, universityId));
  }, []);

  const clearAllCarts = useCallback(() => {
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
      universityCarts: store.cart.carts,
      totalQuantity,
      merchandiseSubtotalThb,
      getUniversityCart,
      getUniversityCartBySlug: getUniversityCartSlug,
      addItem,
      updateQuantity,
      updateSize,
      removeLine,
      updateDraft,
      syncCatalogSnapshots,
      clearUniversityCart,
      clearAllCarts
    }),
    [
      store.hydrated,
      store.cart,
      totalQuantity,
      merchandiseSubtotalThb,
      getUniversityCart,
      getUniversityCartSlug,
      addItem,
      updateQuantity,
      updateSize,
      removeLine,
      updateDraft,
      syncCatalogSnapshots,
      clearUniversityCart,
      clearAllCarts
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
