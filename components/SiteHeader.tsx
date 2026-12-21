"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { ArrowLeft, ChevronDown, X } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { HeaderCartLink } from "@/components/HeaderCartLink";
import {
  EXIT_EASE,
  LUXURY_EASE
} from "@/components/storefront/StorefrontMotion";
import { BRAND } from "@/lib/domain/brand";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";
import type { StoreNavigationData } from "@/lib/storefront/types";

type SiteHeaderProps = {
  nav?: StoreNavigationData;
  activeUniversitySlug?: string;
  hideCart?: boolean;
  minimalCheckout?: boolean;
};

export function SiteHeader({
  nav,
  activeUniversitySlug,
  hideCart = false,
  minimalCheckout = false
}: SiteHeaderProps = {}) {
  const pathname = usePathname();
  const [mobileOpenAtPath, setMobileOpenAtPath] = useState<string | null>(null);
  const [campusOpenAtPath, setCampusOpenAtPath] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const mobileMenuOpen = mobileOpenAtPath === pathname;
  const campusMenuOpen = campusOpenAtPath === pathname;

  const setMobileMenuOpen = useCallback(
    (open: boolean) => {
      setMobileOpenAtPath(open ? pathname : null);
    },
    [pathname]
  );

  const setCampusMenuOpen = useCallback(
    (open: boolean | ((prev: boolean) => boolean)) => {
      setCampusOpenAtPath((prev) => {
        const currentlyOpen = prev === pathname;
        const next = typeof open === "function" ? open(currentlyOpen) : open;
        return next ? pathname : null;
      });
    },
    [pathname]
  );

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const mobileCloseRef = useRef<HTMLButtonElement | null>(null);
  const universities = nav?.universities ?? [];

  const currentUniversity =
    universities.find((u) => u.slug === activeUniversitySlug) ?? null;

  // Passive scroll listener for subtle header elevation once scrolled past top.
  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 10;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close desktop campus menu on outside click or Escape.
  useEffect(() => {
    if (!campusMenuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setCampusMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setCampusMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [campusMenuOpen, setCampusMenuOpen]);

  // Lock body scroll & manage focus for mobile navigation drawer.
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = window.requestAnimationFrame(() => {
      mobileCloseRef.current?.focus();
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen, setMobileMenuOpen]);

  const isTrackingActive = pathname === "/tracking";
  const isHomeActive = pathname === "/";

  return (
    <>
      <header
        className={`site-header${minimalCheckout ? " is-minimal" : ""}`}
        data-scrolled={scrolled ? "true" : "false"}
      >
        <div className="site-header-inner">
          {/* Left slot: Mobile morphing menu / Desktop shop navigation */}
          <div className="header-slot header-slot-left">
            {minimalCheckout ? (
              <Link href="/" className="nav-link nav-back-link">
                <ArrowLeft size={15} strokeWidth={1.5} aria-hidden="true" />
                <span>Store</span>
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  className="nav-menu-trigger"
                  aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                  aria-expanded={mobileMenuOpen}
                  aria-controls="storefront-mobile-menu"
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                >
                  <span
                    className="nav-menu-bars"
                    data-open={mobileMenuOpen ? "true" : "false"}
                    aria-hidden="true"
                  />
                </button>

                <nav
                  className="header-desktop-nav"
                  aria-label="Primary storefront navigation"
                >
                  <Link
                    href="/"
                    className={`nav-link${isHomeActive ? " is-active" : ""}`}
                    aria-current={isHomeActive ? "page" : undefined}
                  >
                    Store
                  </Link>

                  {universities.length > 0 ? (
                    <div className="nav-dropdown" ref={dropdownRef}>
                      <button
                        type="button"
                        className={`nav-link nav-dropdown-trigger${
                          currentUniversity ? " is-active" : ""
                        }`}
                        aria-expanded={campusMenuOpen}
                        aria-haspopup="true"
                        onClick={() => setCampusMenuOpen((open) => !open)}
                      >
                        <span>
                          {currentUniversity
                            ? formatEditorialTitle(currentUniversity.nameEn)
                            : "Universities"}
                        </span>
                        <ChevronDown
                          size={14}
                          strokeWidth={1.5}
                          className={`nav-chevron${campusMenuOpen ? " is-open" : ""}`}
                          aria-hidden="true"
                        />
                      </button>

                      <AnimatePresence>
                        {campusMenuOpen ? (
                          <m.div
                            className="nav-popover"
                            role="region"
                            aria-label="Universities and collections"
                            initial={{
                              opacity: 0,
                              clipPath: "inset(0 0 100% 0)"
                            }}
                            animate={{
                              opacity: 1,
                              clipPath: "inset(0 0 0% 0)"
                            }}
                            exit={{
                              opacity: 0,
                              clipPath: "inset(0 0 100% 0)",
                              transition: { duration: 0.18, ease: EXIT_EASE }
                            }}
                            transition={{ duration: 0.3, ease: LUXURY_EASE }}
                          >
                            <div className="nav-popover-list">
                              {universities.map((uni) => {
                                const isCurrentUni =
                                  uni.slug === activeUniversitySlug;
                                return (
                                  <div
                                    key={uni.id}
                                    className="nav-popover-group"
                                  >
                                    <Link
                                      href={`/shop/${uni.slug}`}
                                      className={`nav-popover-uni${
                                        isCurrentUni ? " is-current" : ""
                                      }`}
                                      onClick={() => setCampusMenuOpen(false)}
                                    >
                                      <span className="nav-popover-uni-en">
                                        {formatEditorialTitle(uni.nameEn)}
                                      </span>
                                      <span className="nav-popover-uni-th">
                                        {uni.nameTh}
                                      </span>
                                    </Link>

                                    {uni.collections.length > 0 ? (
                                      <div className="nav-popover-cols">
                                        {uni.collections.map((col) => (
                                          <Link
                                            key={`${uni.slug}-${col.slug}`}
                                            href={`/shop/${uni.slug}/${col.slug}`}
                                            className="nav-popover-col"
                                            onClick={() =>
                                              setCampusMenuOpen(false)
                                            }
                                          >
                                            <span>{col.name}</span>
                                            {!col.purchasable ? (
                                              <span className="nav-popover-closed">
                                                Closed
                                              </span>
                                            ) : null}
                                          </Link>
                                        ))}
                                      </div>
                                    ) : null}
                                  </div>
                                );
                              })}
                            </div>
                          </m.div>
                        ) : null}
                      </AnimatePresence>
                    </div>
                  ) : null}

                  {currentUniversity &&
                  currentUniversity.collections.length > 0 ? (
                    <div className="header-col-links">
                      {currentUniversity.collections.slice(0, 2).map((col) => {
                        const colHref = `/shop/${currentUniversity.slug}/${col.slug}`;
                        const active = pathname === colHref;
                        return (
                          <Link
                            key={col.slug}
                            href={colHref}
                            className={`nav-link${active ? " is-active" : ""}`}
                            aria-current={active ? "page" : undefined}
                          >
                            {col.name}
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                </nav>
              </>
            )}
          </div>

          {/* Center slot: Official The King-Gallery Logo */}
          <div className="header-slot header-slot-center">
            <Link href="/" className="wordmark" aria-label={BRAND.name}>
              <BrandLogo variant="header" priority />
            </Link>
          </div>

          {/* Right slot: Track Order & Bag */}
          <div className="header-slot header-slot-right">
            <Link
              href="/tracking"
              className={`nav-link nav-track-link${
                isTrackingActive ? " is-active" : ""
              }`}
              aria-current={isTrackingActive ? "page" : undefined}
            >
              Track Order
            </Link>

            {!hideCart && pathname !== "/checkout/success" ? (
              <HeaderCartLink />
            ) : null}
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen ? (
          <m.div
            id="storefront-mobile-menu"
            className="mobile-nav-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Storefront navigation menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              transition: { duration: 0.18, ease: EXIT_EASE }
            }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setMobileMenuOpen(false);
              }
            }}
          >
            <m.nav
              className="mobile-nav-drawer"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{
                x: "-100%",
                transition: { duration: 0.22, ease: EXIT_EASE }
              }}
              transition={{ duration: 0.34, ease: LUXURY_EASE }}
            >
              <div className="mobile-nav-head">
                <span className="mobile-nav-brand">{BRAND.wordmark}</span>
                <button
                  ref={mobileCloseRef}
                  type="button"
                  className="bag-drawer-close"
                  aria-label="Close menu"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <X size={18} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>

              <div className="mobile-nav-body">
                <Link
                  href="/"
                  className="mobile-nav-primary"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Store
                </Link>

                {universities.length > 0 ? (
                  <div className="mobile-nav-section">
                    <p className="mobile-nav-heading">Universities</p>
                    <div className="mobile-nav-universities">
                      {universities.map((uni, index) => (
                        <m.div
                          key={uni.id}
                          className="mobile-nav-uni-block"
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{
                            duration: 0.3,
                            delay: Math.min(index * 0.045, 0.18),
                            ease: LUXURY_EASE
                          }}
                        >
                          <Link
                            href={`/shop/${uni.slug}`}
                            className="mobile-nav-uni-link"
                            onClick={() => setMobileMenuOpen(false)}
                          >
                            <span className="mobile-nav-uni-en">
                              {formatEditorialTitle(uni.nameEn)}
                            </span>
                            <span className="mobile-nav-uni-th">
                              {uni.nameTh}
                            </span>
                          </Link>

                          {uni.collections.length > 0 ? (
                            <div className="mobile-nav-cols">
                              {uni.collections.map((col) => (
                                <Link
                                  key={`${uni.slug}-${col.slug}`}
                                  href={`/shop/${uni.slug}/${col.slug}`}
                                  className="mobile-nav-col-link"
                                  onClick={() => setMobileMenuOpen(false)}
                                >
                                  <span>{col.name}</span>
                                  {!col.purchasable ? (
                                    <span className="nav-popover-closed">
                                      ปิดรับ
                                    </span>
                                  ) : null}
                                </Link>
                              ))}
                            </div>
                          ) : null}
                        </m.div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="mobile-nav-section">
                  <p className="mobile-nav-heading">Customer Care</p>
                  <div className="mobile-nav-utilities">
                    <Link
                      href="/tracking"
                      className="mobile-nav-utility-link"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      <span>Track Order</span>
                      <span className="mobile-nav-utility-th">
                        ติดตามคำสั่งซื้อ
                      </span>
                    </Link>
                    <Link
                      href="/cart"
                      className="mobile-nav-utility-link"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      <span>Shopping Bag</span>
                      <span className="mobile-nav-utility-th">ตะกร้าสินค้า</span>
                    </Link>
                  </div>
                </div>
              </div>
            </m.nav>
          </m.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
