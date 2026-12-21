"use client";

import Link from "next/link";
import { m } from "motion/react";
import { useCheckout } from "@/components/checkout/CheckoutProvider";
import { LUXURY_EASE } from "@/components/storefront/StorefrontMotion";

/**
 * Minimal, serene monochrome Order Success view.
 *
 * Omits all visible order details (ID, status cards, delivery info, jersey
 * summary, and price breakdown) to present an editorial luxury fashion-house
 * confirmation while preserving all underlying order persistence and tracking.
 */
export function CheckoutSuccessView() {
  const { setConfirmedOrder } = useCheckout();

  return (
    <m.div
      className="order-success"
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.48, ease: LUXURY_EASE }}
    >
      <div className="order-success-mark" aria-hidden="true">
        <svg
          className="order-success-svg"
          viewBox="0 0 72 72"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <m.circle
            cx="36"
            cy="36"
            r="34"
            stroke="currentColor"
            strokeWidth="1.25"
            initial={{ pathLength: 0, opacity: 0.3 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.65, ease: LUXURY_EASE }}
          />
          <m.path
            d="M23.5 36.8L32 45.2L49 27.8"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.42, delay: 0.32, ease: LUXURY_EASE }}
          />
        </svg>
      </div>

      <h1 className="order-success-title">
        <span className="order-success-title-lead">ORDER</span>{" "}
        <span className="order-success-title-accent">placed.</span>
      </h1>

      <p className="order-success-subtitle">
        สั่งซื้อสำเร็จ เราได้รับคำสั่งซื้อและสลิปการโอนเงินของคุณเรียบร้อยแล้ว
      </p>

      <p className="order-success-status">
        สถานะ: รอทีมงานตรวจสอบสลิปการโอนเงินก่อนเริ่มดำเนินการผลิต
      </p>

      <span className="order-success-rule" aria-hidden="true" />

      <div className="order-success-note">
        <p>Thank you for your trust.</p>
        <p>We hope this piece becomes one of your favorites.</p>
        <p className="order-success-signoff">Until we meet again.</p>
      </div>

      <div className="order-success-actions">
        <Link
          className="btn btn-primary order-success-btn"
          href="/tracking"
          onClick={() => setConfirmedOrder(null)}
        >
          ติดตามคำสั่งซื้อ
        </Link>
        <Link
          className="btn btn-secondary order-success-btn"
          href="/"
          onClick={() => setConfirmedOrder(null)}
        >
          เลือกซื้อสินค้าต่อ
        </Link>
      </div>
    </m.div>
  );
}
