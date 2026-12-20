"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/CartProvider";
import { KgSwitchDialog } from "@/components/flagship/KgSwitchDialog";
import { displayTitle } from "@/lib/storefront/display";

/**
 * Shown while browsing a campus other than the one in the cart, so a shopper
 * learns about the one-campus-per-order rule before choosing a size.
 */
export function KgCampusNotice({
  viewing
}: {
  viewing: { id: string; nameEn: string };
}) {
  const { hydrated, cart, totalQuantity, clearCart } = useCart();
  const [confirming, setConfirming] = useState(false);

  if (
    !hydrated ||
    totalQuantity === 0 ||
    !cart.university ||
    cart.university.id === viewing.id
  ) {
    return null;
  }

  const inCart = { ...cart.university, nameEn: displayTitle(cart.university.nameEn) };

  return (
    <>
      <div className="kg-notice" role="status">
        <p className="kg-th">
          ตะกร้าของคุณมีสินค้าของ <strong>{inCart.nameEn}</strong> {totalQuantity} ตัว
        </p>
        <div className="kg-notice-actions">
          <Link href={`/shop/${inCart.slug}`} className="kg-link">
            Back to {inCart.nameEn}
          </Link>
          <button
            type="button"
            className="kg-link"
            onClick={() => setConfirming(true)}
          >
            Clear cart to shop {viewing.nameEn}
          </button>
        </div>
      </div>

      {confirming ? (
        <KgSwitchDialog
          currentCampus={inCart.nameEn}
          nextCampus={viewing.nameEn}
          confirmLabel="Clear cart"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            clearCart();
            setConfirming(false);
          }}
        />
      ) : null}
    </>
  );
}
