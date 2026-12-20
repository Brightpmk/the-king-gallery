"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { useCart } from "@/components/CartProvider";

export function HeaderCartLink() {
  const pathname = usePathname();
  const { hydrated, totalQuantity } = useCart();
  const count = hydrated ? totalQuantity : 0;
  const isActive = pathname === "/cart" || pathname.startsWith("/checkout");

  return (
    <Link
      href="/cart"
      className="cart-btn"
      data-has-items={count > 0 ? "true" : "false"}
      aria-current={isActive ? "page" : undefined}
      aria-label={count === 1 ? "Bag, 1 item" : `Bag, ${count} items`}
    >
      <ShoppingBag size={16} strokeWidth={1.5} aria-hidden="true" />
      <span className="cart-btn-label">Bag</span>
      {count > 0 ? (
        <span className="cart-btn-count" aria-hidden="true">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
