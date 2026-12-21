"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { Check, Minus, Plus, ShoppingBag, X } from "lucide-react";
import { useBagDrawer } from "@/components/BagDrawerProvider";
import { useCart } from "@/components/CartProvider";
import { StoreImage } from "@/components/StoreImage";
import {
  AnimatedValue,
  EXIT_EASE,
  LUXURY_EASE
} from "@/components/storefront/StorefrontMotion";
import { checkOrderQuantityBounds, type CartLine } from "@/lib/domain/cart";
import {
  calculateQuantityDiscountThb,
  calculateShippingFeeThb
} from "@/lib/domain/pricing";
import { isJerseySize, type JerseySize } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";
import {
  formatEditorialTitle,
  resolveDisplayColourLabel
} from "@/lib/storefront/color-swatch";

const BAG_FOCUSABLE =
  'a[href], button:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function BagDrawer() {
  const pathname = usePathname();
  const { isOpen, lastAddedLabel, rules, closeBag } = useBagDrawer();
  const {
    hydrated,
    cart,
    totalQuantity,
    merchandiseSubtotalThb,
    updateQuantity,
    updateSize,
    removeLine
  } = useCart();

  const [limitFeedback, setLimitFeedback] = useState("");
  const drawerRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const prevPathRef = useRef(pathname);

  const handleClose = useCallback(() => {
    setLimitFeedback("");
    closeBag();
  }, [closeBag]);

  // Close drawer cleanly on route navigation.
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      if (isOpen) {
        closeBag();
      }
    }
  }, [pathname, isOpen, closeBag]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    returnFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus({ preventScroll: true });
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleClose();
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;
      const nodes = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(BAG_FOCUSABLE)
      ).filter((node) => node.offsetParent !== null);
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (!first || !last) return;
      const current = document.activeElement;
      if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      returnFocusRef.current?.focus({ preventScroll: true });
    };
  }, [isOpen, handleClose]);

  // Never render the storefront bag drawer on Admin routes.
  if (pathname.startsWith("/admin")) {
    return null;
  }

  const discountThb = rules
    ? calculateQuantityDiscountThb(
        totalQuantity,
        merchandiseSubtotalThb,
        rules.quantityDiscount
      )
    : 0;
  const netMerchandiseThb = merchandiseSubtotalThb - discountThb;
  const estimatedShippingThb = rules
    ? calculateShippingFeeThb(totalQuantity, "shipping", rules.shippingRates)
    : null;
  const remainingForDiscount =
    rules &&
    rules.quantityDiscount.enabled &&
    rules.quantityDiscount.fixedDiscountThb > 0 &&
    totalQuantity > 0 &&
    totalQuantity < rules.quantityDiscount.minQuantity
      ? rules.quantityDiscount.minQuantity - totalQuantity
      : 0;

  function handleStepQuantity(line: CartLine, delta: number) {
    setLimitFeedback("");
    const nextQty = line.instanceIds.length + delta;
    if (delta > 0 && rules) {
      const check = checkOrderQuantityBounds({
        nextTotalQuantity: totalQuantity + delta,
        maxOrderQuantity: rules.maxOrderQuantity,
        serverMaxJerseys: rules.serverMaxJerseys
      });
      if (!check.ok) {
        setLimitFeedback(check.message);
        return;
      }
    }
    updateQuantity(line.lineId, nextQty);
  }

  const isMobilePopup =
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 767px)").matches;

  return (
    <AnimatePresence>
      {isOpen ? (
        <m.div
          className="bag-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bag-drawer-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{
            opacity: 0,
            transition: { duration: 0.2, ease: EXIT_EASE }
          }}
          transition={{ duration: 0.24, ease: LUXURY_EASE }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              handleClose();
            }
          }}
        >
          <m.aside
            ref={drawerRef}
            className="bag-drawer"
            initial={
              isMobilePopup ? { opacity: 0, y: 16, scale: 0.98 } : { x: "100%" }
            }
            animate={
              isMobilePopup ? { opacity: 1, y: 0, scale: 1 } : { x: 0 }
            }
            exit={
              isMobilePopup
                ? {
                    opacity: 0,
                    y: 10,
                    scale: 0.985,
                    transition: { duration: 0.18, ease: EXIT_EASE }
                  }
                : {
                    x: "100%",
                    transition: { duration: 0.24, ease: EXIT_EASE }
                  }
            }
            transition={{
              duration: isMobilePopup ? 0.3 : 0.36,
              ease: LUXURY_EASE
            }}
          >
            <header className="bag-drawer-head">
              <div className="bag-drawer-title-group">
                <h2 id="bag-drawer-title" className="bag-drawer-title">
                  Shopping Bag
                </h2>
                {hydrated && totalQuantity > 0 ? (
                  <span className="bag-drawer-count">
                    {totalQuantity} {totalQuantity === 1 ? "piece" : "pieces"}
                  </span>
                ) : null}
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                className="bag-drawer-close"
                aria-label="Close shopping bag"
                onClick={handleClose}
              >
                <X size={18} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </header>

            <AnimatePresence initial={false}>
              {lastAddedLabel ? (
                <m.div
                  key={lastAddedLabel}
                  className="bag-drawer-toast"
                  role="status"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.24, ease: LUXURY_EASE }}
                >
                  <Check size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>เพิ่มลงตะกร้าแล้ว — {lastAddedLabel}</span>
                </m.div>
              ) : null}
            </AnimatePresence>

            {!hydrated ? (
              <div className="bag-drawer-body" aria-busy="true">
                <div
                  className="skeleton-block"
                  style={{ height: "96px", width: "100%" }}
                />
              </div>
            ) : cart.lines.length === 0 || !cart.university ? (
              <div className="bag-drawer-empty">
                <span className="state-mark" aria-hidden="true">
                  <ShoppingBag size={20} strokeWidth={1.35} />
                </span>
                <h3>ตะกร้าสินค้ายังว่างอยู่</h3>
                <p>เลือกคอลเลกชันและสีเสื้อที่ต้องการเพื่อเริ่มต้นสั่งพรีออเดอร์</p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleClose}
                >
                  Explore Collections
                </button>
              </div>
            ) : (
              <>
                <div className="bag-drawer-campus">
                  <span className="bag-drawer-campus-label">University</span>
                  <span className="bag-drawer-campus-value">
                    {formatEditorialTitle(cart.university.nameEn)} —{" "}
                    {cart.university.nameTh}
                  </span>
                </div>

                {limitFeedback ? (
                  <div className="bag-drawer-alert" role="status">
                    {limitFeedback}
                  </div>
                ) : null}

                <div className="bag-drawer-body">
                  <ul className="bag-drawer-list">
                    <AnimatePresence initial={false}>
                      {cart.lines.map((line) => {
                        const qty = line.instanceIds.length;
                        const lineTotal = qty * line.unitPriceThb;
                        return (
                          <m.li
                            key={line.lineId}
                            layout="position"
                            className="bag-drawer-item"
                            initial={{ opacity: 0, x: 12 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{
                              opacity: 0,
                              x: 18,
                              transition: { duration: 0.18, ease: EXIT_EASE }
                            }}
                            transition={{ duration: 0.26, ease: LUXURY_EASE }}
                          >
                            <Link
                              href={`/products/${encodeURIComponent(line.productId)}`}
                              className="bag-drawer-thumb"
                              onClick={handleClose}
                              aria-label={`View ${formatEditorialTitle(line.productName)}`}
                            >
                              <StoreImage
                                src={line.coverImageUrl}
                                alt={`${line.productName} — ${line.color}`}
                                sizes="84px"
                                fit="contain"
                              />
                            </Link>

                            <div className="bag-drawer-item-info">
                              <div className="bag-drawer-item-top">
                                <div>
                                  <Link
                                    href={`/products/${encodeURIComponent(line.productId)}`}
                                    className="bag-drawer-item-name"
                                    onClick={handleClose}
                                  >
                                    {formatEditorialTitle(line.productName)}
                                  </Link>
                                  <p className="bag-drawer-item-sub">
                                    {line.collectionName} —{" "}
                                    {resolveDisplayColourLabel(
                                      line.color,
                                      line.productName
                                    )}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  className="bag-drawer-remove"
                                  aria-label={`Remove ${line.productName} size ${line.size}`}
                                  onClick={() => {
                                    setLimitFeedback("");
                                    removeLine(line.lineId);
                                  }}
                                >
                                  <X
                                    size={15}
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                </button>
                              </div>

                              <div className="bag-drawer-item-controls">
                                <label className="bag-drawer-size-wrap">
                                  <span className="sr-only">
                                    Size for {line.productName}
                                  </span>
                                  <select
                                    className="bag-drawer-size-select"
                                    value={line.size}
                                    onChange={(event) => {
                                      if (isJerseySize(event.target.value)) {
                                        updateSize(
                                          line.lineId,
                                          event.target.value as JerseySize
                                        );
                                      }
                                    }}
                                  >
                                    {line.availableSizes.map((sz) => {
                                      const fee = line.sizeSurcharges[sz] ?? 0;
                                      return (
                                        <option key={sz} value={sz}>
                                          {fee > 0
                                            ? `${sz} (+${formatThb(fee)})`
                                            : sz}
                                        </option>
                                      );
                                    })}
                                  </select>
                                </label>

                                <div
                                  className="qty is-compact"
                                  role="group"
                                  aria-label={`Quantity for ${line.productName}`}
                                >
                                  <button
                                    type="button"
                                    className="qty-btn"
                                    disabled={qty <= 1}
                                    aria-label="Decrease quantity"
                                    onClick={() => handleStepQuantity(line, -1)}
                                  >
                                    <Minus
                                      size={13}
                                      strokeWidth={1.5}
                                      aria-hidden="true"
                                    />
                                  </button>
                                  <span className="qty-value">{qty}</span>
                                  <button
                                    type="button"
                                    className="qty-btn"
                                    disabled={Boolean(
                                      rules &&
                                        rules.maxOrderQuantity !== null &&
                                        totalQuantity >= rules.maxOrderQuantity
                                    )}
                                    aria-label="Increase quantity"
                                    onClick={() => handleStepQuantity(line, 1)}
                                  >
                                    <Plus
                                      size={13}
                                      strokeWidth={1.5}
                                      aria-hidden="true"
                                    />
                                  </button>
                                </div>

                                <span className="bag-drawer-item-price">
                                  <AnimatedValue value={formatThb(lineTotal)} />
                                </span>
                              </div>
                            </div>
                          </m.li>
                        );
                      })}
                    </AnimatePresence>
                  </ul>
                </div>

                <footer className="bag-drawer-foot">
                  {remainingForDiscount > 0 && rules ? (
                    <p className="bag-drawer-promo">
                      เพิ่มอีก {remainingForDiscount} ตัว รับส่วนลด{" "}
                      {formatThb(rules.quantityDiscount.fixedDiscountThb)}
                    </p>
                  ) : null}

                  <dl className="bag-drawer-totals">
                    <div className="bag-drawer-total-row">
                      <dt>ยอดรวมสินค้า</dt>
                      <dd>
                        <AnimatedValue value={formatThb(netMerchandiseThb)} />
                      </dd>
                    </div>
                    {discountThb > 0 ? (
                      <div className="bag-drawer-total-row is-sub">
                        <dt>ส่วนลดจำนวน</dt>
                        <dd>-{formatThb(discountThb)}</dd>
                      </div>
                    ) : null}
                    {estimatedShippingThb !== null ? (
                      <div className="bag-drawer-total-row is-sub">
                        <dt>ค่าจัดส่งโดยประมาณ</dt>
                        <dd>{formatThb(estimatedShippingThb)} (รับเอง ฿0)</dd>
                      </div>
                    ) : null}
                  </dl>

                  <p className="bag-drawer-note">
                    ระบุชื่อและหมายเลขสกรีนรายตัวในขั้นตอนถัดไป (รวมในราคาแล้ว)
                  </p>

                  <div className="bag-drawer-actions">
                    <Link
                      href="/checkout/customize"
                      className="btn btn-primary btn-block is-thai"
                      onClick={handleClose}
                    >
                      ดำเนินการสกรีนชื่อ &amp; หมายเลข
                    </Link>

                    <Link
                      href="/cart"
                      className="btn btn-secondary btn-block is-thai"
                      onClick={handleClose}
                    >
                      ดูตะกร้าสินค้าทั้งหมด
                    </Link>
                  </div>
                </footer>
              </>
            )}
          </m.aside>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
