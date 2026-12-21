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
import {
  checkOrderQuantityBounds,
  getUniversityCartQuantity,
  getUniversityCartSubtotalThb,
  type CartLine,
  type UniversityCart
} from "@/lib/domain/cart";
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
  const { isOpen, lastAddedLabel, lastAddedUniversityId, rules, closeBag } =
    useBagDrawer();
  const {
    hydrated,
    universityCarts,
    totalQuantity,
    updateQuantity,
    updateSize,
    removeLine
  } = useCart();

  const [limitFeedbackByUni, setLimitFeedbackByUni] = useState<
    Record<string, string>
  >({});
  const drawerRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const prevPathRef = useRef(pathname);

  const handleClose = useCallback(() => {
    setLimitFeedbackByUni({});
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
      if (lastAddedUniversityId && bodyRef.current) {
        const target = bodyRef.current.querySelector<HTMLElement>(
          `[data-bag-uni-id="${CSS.escape(lastAddedUniversityId)}"]`
        );
        target?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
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
  }, [isOpen, lastAddedUniversityId, handleClose]);

  // Never render the storefront bag drawer on Admin routes.
  if (pathname.startsWith("/admin")) {
    return null;
  }

  function clearUniFeedback(universityId: string) {
    setLimitFeedbackByUni((prev) => {
      if (!prev[universityId]) return prev;
      const next = { ...prev };
      delete next[universityId];
      return next;
    });
  }

  function handleStepQuantity(
    uCart: UniversityCart,
    line: CartLine,
    delta: number
  ) {
    const uniId = uCart.university.id;
    clearUniFeedback(uniId);
    const nextQty = line.instanceIds.length + delta;
    if (delta > 0 && rules) {
      const uniTotal = getUniversityCartQuantity(uCart);
      const check = checkOrderQuantityBounds({
        nextTotalQuantity: uniTotal + delta,
        maxOrderQuantity: rules.maxOrderQuantity,
        serverMaxJerseys: rules.serverMaxJerseys
      });
      if (!check.ok) {
        setLimitFeedbackByUni((prev) => ({
          ...prev,
          [uniId]: check.message
        }));
        return;
      }
    }
    updateQuantity(uniId, line.lineId, nextQty);
  }

  function renderCartLines(uCart: UniversityCart, uniQty: number) {
    const uniId = uCart.university.id;
    return (
      <ul className="bag-drawer-list">
        <AnimatePresence initial={false}>
          {uCart.lines.map((line) => {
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
                        clearUniFeedback(uniId);
                        removeLine(uniId, line.lineId);
                      }}
                    >
                      <X size={15} strokeWidth={1.5} aria-hidden="true" />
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
                              uniId,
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
                              {fee > 0 ? `${sz} (+${formatThb(fee)})` : sz}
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
                        onClick={() => handleStepQuantity(uCart, line, -1)}
                      >
                        <Minus size={13} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      <span className="qty-value">{qty}</span>
                      <button
                        type="button"
                        className="qty-btn"
                        disabled={Boolean(
                          rules &&
                            rules.maxOrderQuantity !== null &&
                            uniQty >= rules.maxOrderQuantity
                        )}
                        aria-label="Increase quantity"
                        onClick={() => handleStepQuantity(uCart, line, 1)}
                      >
                        <Plus size={13} strokeWidth={1.5} aria-hidden="true" />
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
    );
  }

  const isMobilePopup =
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 767px)").matches;

  const isMultiUniversity = universityCarts.length > 1;
  const singleCart = universityCarts.length === 1 ? universityCarts[0] : null;

  const singleQty = singleCart ? getUniversityCartQuantity(singleCart) : 0;
  const singleSubtotalThb = singleCart
    ? getUniversityCartSubtotalThb(singleCart)
    : 0;
  const singleDiscountThb =
    singleCart && rules
      ? calculateQuantityDiscountThb(
          singleQty,
          singleSubtotalThb,
          rules.quantityDiscount
        )
      : 0;
  const singleNetThb = singleSubtotalThb - singleDiscountThb;
  const singleEstShippingThb =
    singleCart && rules
      ? calculateShippingFeeThb(singleQty, "shipping", rules.shippingRates)
      : null;
  const singleRemainingForDiscount =
    singleCart &&
    rules &&
    rules.quantityDiscount.enabled &&
    rules.quantityDiscount.fixedDiscountThb > 0 &&
    singleQty > 0 &&
    singleQty < rules.quantityDiscount.minQuantity
      ? rules.quantityDiscount.minQuantity - singleQty
      : 0;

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
            ) : universityCarts.length === 0 ? (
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
            ) : singleCart ? (
              <>
                <div className="bag-drawer-campus">
                  <span className="bag-drawer-campus-label">University</span>
                  <span className="bag-drawer-campus-value">
                    {formatEditorialTitle(singleCart.university.nameEn)} —{" "}
                    {singleCart.university.nameTh}
                  </span>
                </div>

                {limitFeedbackByUni[singleCart.university.id] ? (
                  <div className="bag-drawer-alert" role="status">
                    {limitFeedbackByUni[singleCart.university.id]}
                  </div>
                ) : null}

                <div ref={bodyRef} className="bag-drawer-body">
                  {renderCartLines(singleCart, singleQty)}
                </div>

                <footer className="bag-drawer-foot">
                  {singleRemainingForDiscount > 0 && rules ? (
                    <p className="bag-drawer-promo">
                      เพิ่มอีก {singleRemainingForDiscount} ตัว รับส่วนลด{" "}
                      {formatThb(rules.quantityDiscount.fixedDiscountThb)}
                    </p>
                  ) : null}

                  <dl className="bag-drawer-totals">
                    <div className="bag-drawer-total-row">
                      <dt>ยอดรวมสินค้า</dt>
                      <dd>
                        <AnimatedValue value={formatThb(singleNetThb)} />
                      </dd>
                    </div>
                    {singleDiscountThb > 0 ? (
                      <div className="bag-drawer-total-row is-sub">
                        <dt>ส่วนลดจำนวน</dt>
                        <dd>-{formatThb(singleDiscountThb)}</dd>
                      </div>
                    ) : null}
                    {singleEstShippingThb !== null ? (
                      <div className="bag-drawer-total-row is-sub">
                        <dt>ค่าจัดส่งโดยประมาณ</dt>
                        <dd>{formatThb(singleEstShippingThb)} (รับเอง ฿0)</dd>
                      </div>
                    ) : null}
                  </dl>

                  <p className="bag-drawer-note">
                    ระบุชื่อและหมายเลขสกรีนรายตัวในขั้นตอนถัดไป (รวมในราคาแล้ว)
                  </p>

                  <div className="bag-drawer-actions">
                    <Link
                      href={`/checkout/customize?university=${encodeURIComponent(singleCart.university.slug)}`}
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
            ) : isMultiUniversity ? (
              <>
                <div className="bag-drawer-multi-note">
                  <span>
                    {universityCarts.length} มหาวิทยาลัย · ชำระเงินแยกทีละมหาวิทยาลัย
                  </span>
                </div>

                <div ref={bodyRef} className="bag-drawer-body is-multi">
                  <div className="bag-uni-groups">
                    {universityCarts.map((uCart) => {
                      const uniId = uCart.university.id;
                      const uniEn = formatEditorialTitle(
                        uCart.university.nameEn
                      );
                      const uniQty = getUniversityCartQuantity(uCart);
                      const uniSubtotal = getUniversityCartSubtotalThb(uCart);
                      const uniDiscount = rules
                        ? calculateQuantityDiscountThb(
                            uniQty,
                            uniSubtotal,
                            rules.quantityDiscount
                          )
                        : 0;
                      const uniNet = uniSubtotal - uniDiscount;
                      const uniShipping = rules
                        ? calculateShippingFeeThb(
                            uniQty,
                            "shipping",
                            rules.shippingRates
                          )
                        : null;
                      const remainingForDiscount =
                        rules &&
                        rules.quantityDiscount.enabled &&
                        rules.quantityDiscount.fixedDiscountThb > 0 &&
                        uniQty > 0 &&
                        uniQty < rules.quantityDiscount.minQuantity
                          ? rules.quantityDiscount.minQuantity - uniQty
                          : 0;
                      const feedback = limitFeedbackByUni[uniId];

                      return (
                        <section
                          key={uniId}
                          data-bag-uni-id={uniId}
                          className="bag-uni-group"
                          aria-label={`ตะกร้าสินค้า ${uniEn}`}
                        >
                          <header className="bag-uni-group-head">
                            <div className="bag-uni-group-title-wrap">
                              <h3 className="bag-uni-group-title">{uniEn}</h3>
                              <span className="bag-uni-group-th">
                                {uCart.university.nameTh}
                              </span>
                            </div>
                            <span className="bag-uni-group-count">
                              {uniQty} ตัว
                            </span>
                          </header>

                          {feedback ? (
                            <div
                              className="bag-drawer-alert is-inline"
                              role="status"
                            >
                              {feedback}
                            </div>
                          ) : null}

                          {renderCartLines(uCart, uniQty)}

                          <div className="bag-uni-group-foot">
                            {remainingForDiscount > 0 && rules ? (
                              <p className="bag-drawer-promo is-compact">
                                เพิ่มอีก {remainingForDiscount} ตัว รับส่วนลด{" "}
                                {formatThb(
                                  rules.quantityDiscount.fixedDiscountThb
                                )}
                              </p>
                            ) : null}

                            <dl className="bag-drawer-totals is-compact">
                              <div className="bag-drawer-total-row">
                                <dt>ยอดรวม {uniEn}</dt>
                                <dd>
                                  <AnimatedValue value={formatThb(uniNet)} />
                                </dd>
                              </div>
                              {uniDiscount > 0 ? (
                                <div className="bag-drawer-total-row is-sub">
                                  <dt>ส่วนลดจำนวน</dt>
                                  <dd>-{formatThb(uniDiscount)}</dd>
                                </div>
                              ) : null}
                              {uniShipping !== null ? (
                                <div className="bag-drawer-total-row is-sub">
                                  <dt>ค่าจัดส่งโดยประมาณ</dt>
                                  <dd>{formatThb(uniShipping)} (รับเอง ฿0)</dd>
                                </div>
                              ) : null}
                            </dl>

                            <Link
                              href={`/checkout/customize?university=${encodeURIComponent(uCart.university.slug)}`}
                              className="btn btn-primary btn-sm btn-block is-thai"
                              onClick={handleClose}
                            >
                              ชำระเงิน {uniEn}
                            </Link>
                          </div>
                        </section>
                      );
                    })}
                  </div>
                </div>

                <footer className="bag-drawer-foot is-multi">
                  <p className="bag-drawer-note">
                    ระบุชื่อและหมายเลขสกรีนรายตัวในขั้นตอนถัดไป (รวมในราคาแล้ว)
                  </p>
                  <Link
                    href="/cart"
                    className="btn btn-secondary btn-sm btn-block is-thai"
                    onClick={handleClose}
                  >
                    ดูตะกร้าสินค้าทั้งหมด
                  </Link>
                </footer>
              </>
            ) : null}
          </m.aside>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
