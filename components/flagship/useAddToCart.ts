"use client";

import { useState } from "react";
import { useCart } from "@/components/CartProvider";
import type { SizeSurchargeMap } from "@/lib/domain/catalog";
import { checkOrderQuantityBounds } from "@/lib/domain/cart";
import type { JerseySize } from "@/lib/domain/sizes";
import type { StoreOrderRules } from "@/lib/storefront/types";

export type AddTarget = {
  university: { id: string; slug: string; nameTh: string; nameEn: string };
  collection: { id: string; slug: string; name: string };
  product: {
    productId: string;
    name: string;
    color: string;
    basePriceThb: number;
    availableSizes: JerseySize[];
    coverImageUrl: string | null;
  };
  sizeSurcharges: SizeSurchargeMap;
};

type PendingAdd = { size: JerseySize; quantity: number };

/**
 * Shared "add to cart" behaviour for the grid quick-add and the product page.
 * It applies exactly the rules the cart enforces: one campus per cart (with an
 * explicit replace confirmation) and the order quantity bounds. Prices are
 * never taken from here; the cart and server recompute them.
 */
export function useAddToCart(target: AddTarget, rules: StoreOrderRules) {
  const { cart, totalQuantity, addItem } = useCart();
  const [error, setError] = useState("");
  const [pending, setPending] = useState<PendingAdd | null>(null);

  const sameCampus =
    !cart.university || cart.university.id === target.university.id;
  const existingQuantity = sameCampus ? totalQuantity : 0;
  const maxQuantity =
    rules.maxOrderQuantity !== null
      ? Math.max(1, rules.maxOrderQuantity - existingQuantity)
      : rules.serverMaxJerseys;

  function commit(
    size: JerseySize,
    quantity: number,
    replaceOtherCampus: boolean
  ): boolean {
    const baseQuantity = replaceOtherCampus ? 0 : existingQuantity;
    const bounds = checkOrderQuantityBounds({
      nextTotalQuantity: baseQuantity + quantity,
      maxOrderQuantity: rules.maxOrderQuantity,
      serverMaxJerseys: rules.serverMaxJerseys
    });
    if (!bounds.ok) {
      setError(bounds.message);
      setPending(null);
      return false;
    }

    const result = addItem(
      {
        university: target.university,
        collection: target.collection,
        product: target.product,
        sizeSurcharges: target.sizeSurcharges,
        size,
        quantity
      },
      { replaceCrossUniversityCart: replaceOtherCampus }
    );

    if (result.status === "university_conflict") {
      setPending({ size, quantity });
      return false;
    }

    setPending(null);
    setError("");
    return true;
  }

  return {
    error,
    clearError: () => setError(""),
    maxQuantity,
    existingQuantity,
    cartCampus: cart.university,
    pendingSwitch: pending !== null,
    pendingSize: pending?.size ?? null,
    add: (size: JerseySize, quantity: number) => commit(size, quantity, false),
    confirmSwitch: () => {
      if (!pending) {
        return false;
      }
      return commit(pending.size, pending.quantity, true);
    },
    cancelSwitch: () => setPending(null)
  };
}
