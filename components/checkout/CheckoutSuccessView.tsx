"use client";

import Link from "next/link";
import { useCheckout } from "@/components/checkout/CheckoutProvider";

/**
 * Minimal, editorial monochrome Order Success view.
 *
 * Explicit page-specific design exception to the Tripleo storefront template:
 * omits all visible order details (ID, status cards, delivery info, jersey
 * summary, and price breakdown) to present a serene luxury fashion-house
 * confirmation while preserving all underlying order persistence and tracking.
 */
export function CheckoutSuccessView() {
  const { setConfirmedOrder } = useCheckout();

  return (
    <div className="order-success" role="status" aria-live="polite">
      <div className="order-success-mark" aria-hidden="true">
        <svg
          className="order-success-svg"
          viewBox="0 0 72 72"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle
            className="order-success-ring"
            cx="36"
            cy="36"
            r="34"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            className="order-success-check"
            d="M23.5 36.8L32 45.2L49 27.8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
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

      <span className="order-success-rule" aria-hidden="true" />

      <div className="order-success-note">
        <p>Thank you for your trust.</p>
        <p>We hope this piece becomes one of your favorites.</p>
        <p className="order-success-signoff">Until we meet again. 🤍</p>
      </div>

      <div className="order-success-actions">
        <Link
          className="btn btn-primary order-success-btn"
          href="/tracking"
          onClick={() => setConfirmedOrder(null)}
        >
          Track Order
        </Link>
        <Link
          className="btn btn-secondary order-success-btn"
          href="/"
          onClick={() => setConfirmedOrder(null)}
        >
          Continue Shopping
        </Link>
      </div>
    </div>
  );
}
