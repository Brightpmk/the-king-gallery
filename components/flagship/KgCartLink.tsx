"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/CartProvider";

export function KgCartLink() {
  const pathname = usePathname();
  const { hydrated, totalQuantity } = useCart();
  const count = hydrated ? totalQuantity : 0;
  const isActive = pathname === "/cart" || pathname.startsWith("/checkout");

  return (
    <Link
      href="/cart"
      className="kg-cart-link"
      aria-current={isActive ? "page" : undefined}
      aria-label={count === 1 ? "Cart, 1 item" : `Cart, ${count} items`}
    >
      <span>Cart</span>
      <span className="kg-cart-count" data-empty={count === 0} aria-hidden="true">
        {count > 99 ? "99+" : count}
      </span>
    </Link>
  );
}
