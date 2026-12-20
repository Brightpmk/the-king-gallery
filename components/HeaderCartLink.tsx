"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { useBagDrawer } from "@/components/BagDrawerProvider";
import { useCart } from "@/components/CartProvider";

export function HeaderCartLink() {
  const pathname = usePathname();
  const { hydrated, totalQuantity } = useCart();
  const { openBag } = useBagDrawer();

  const count = hydrated ? totalQuantity : 0;
  const isCartOrCheckout =
    pathname === "/cart" || pathname.startsWith("/checkout");
  const label = count === 1 ? "Bag, 1 item" : `Bag, ${count} items`;

  if (isCartOrCheckout) {
    return (
      <Link
        href="/cart"
        className="nav-bag-btn"
        data-has-items={count > 0 ? "true" : "false"}
        aria-current={pathname === "/cart" ? "page" : undefined}
        aria-label={label}
      >
        <ShoppingBag size={17} strokeWidth={1.45} aria-hidden="true" />
        <span className="nav-bag-label">Bag</span>
        {count > 0 ? (
          <span className="nav-bag-count" aria-hidden="true">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className="nav-bag-btn"
      data-has-items={count > 0 ? "true" : "false"}
      aria-label={label}
      onClick={() => openBag()}
    >
      <ShoppingBag size={17} strokeWidth={1.45} aria-hidden="true" />
      <span className="nav-bag-label">Bag</span>
      {count > 0 ? (
        <span className="nav-bag-count" aria-hidden="true">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </button>
  );
}
