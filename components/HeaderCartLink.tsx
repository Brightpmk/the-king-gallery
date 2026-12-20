"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { ShoppingBag } from "lucide-react";
import { useBagDrawer } from "@/components/BagDrawerProvider";
import { useCart } from "@/components/CartProvider";
import { LUXURY_EASE } from "@/components/storefront/StorefrontMotion";

export function HeaderCartLink() {
  const pathname = usePathname();
  const { hydrated, totalQuantity } = useCart();
  const { openBag } = useBagDrawer();

  const count = hydrated ? totalQuantity : 0;
  const isCartOrCheckout =
    pathname === "/cart" || pathname.startsWith("/checkout");
  const label = count === 1 ? "Bag, 1 item" : `Bag, ${count} items`;

  const badge = (
    <AnimatePresence mode="popLayout" initial={false}>
      {count > 0 ? (
        <m.span
          key={count}
          className="nav-bag-count"
          aria-hidden="true"
          initial={{ scale: 0.72, opacity: 0.4 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.6, opacity: 0 }}
          transition={{ duration: 0.24, ease: LUXURY_EASE }}
        >
          {count > 99 ? "99+" : count}
        </m.span>
      ) : null}
    </AnimatePresence>
  );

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
        {badge}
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
      {badge}
    </button>
  );
}
