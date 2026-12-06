"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { useCart } from "@/components/CartProvider";

export function HeaderCartLink() {
  const pathname = usePathname();
  const { hydrated, totalQuantity } = useCart();
  const count = hydrated ? totalQuantity : 0;
  const isActive =
    pathname === "/cart" || pathname.startsWith("/checkout");

  return (
    <Link
      href="/cart"
      className="header-nav-pill header-cart-link"
      aria-current={isActive ? "page" : undefined}
      aria-label={
        count > 0
          ? `ตะกร้าสินค้า (${count} รายการ)`
          : "ตะกร้าสินค้า (ว่างเปล่า)"
      }
    >
      <ShoppingBag size={16} strokeWidth={1.75} aria-hidden="true" />
      <span className="header-nav-label">ตะกร้า</span>
      {count > 0 ? (
        <span className="header-cart-count" aria-hidden="true">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
