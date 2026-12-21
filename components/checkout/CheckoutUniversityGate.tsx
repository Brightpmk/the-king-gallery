"use client";

import Link from "next/link";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { buildCheckoutStepHref } from "@/components/checkout/CheckoutProvider";
import {
  getUniversityCartQuantity,
  getUniversityCartSubtotalThb,
  type UniversityCart
} from "@/lib/domain/cart";
import { formatThb } from "@/lib/format";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";

export function CheckoutUniversityPicker({
  carts,
  missingRequestedSlug
}: {
  carts: UniversityCart[];
  missingRequestedSlug?: string;
}) {
  return (
    <div className="state checkout-uni-picker">
      <span className="state-mark" aria-hidden="true">
        <ShoppingBag size={20} strokeWidth={1.5} />
      </span>

      <h2>
        {missingRequestedSlug
          ? "ตะกร้าของมหาวิทยาลัยนี้ว่างแล้ว"
          : "เลือกมหาวิทยาลัยที่ต้องการชำระเงิน"}
      </h2>
      <p>
        {missingRequestedSlug
          ? "รายการสินค้าของมหาวิทยาลัยนี้อาจถูกสั่งซื้อหรือลบออกไปแล้ว คุณสามารถเลือกชำระเงินสำหรับมหาวิทยาลัยอื่นที่ยังมีอยู่ในตะกร้าได้"
          : "คุณมีสินค้าจากหลายมหาวิทยาลัยในตะกร้า กรุณาเลือกมหาวิทยาลัยที่ต้องการทำรายการสั่งซื้อทีละครั้ง"}
      </p>

      <div className="checkout-uni-picker-list">
        {carts.map((uCart) => {
          const uniEn = formatEditorialTitle(uCart.university.nameEn);
          const qty = getUniversityCartQuantity(uCart);
          const subtotal = getUniversityCartSubtotalThb(uCart);
          return (
            <Link
              key={uCart.university.id}
              href={buildCheckoutStepHref("customize", uCart.university.slug)}
              className="checkout-uni-picker-item"
            >
              <span className="checkout-uni-picker-copy">
                <span className="checkout-uni-picker-name">{uniEn}</span>
                <span className="checkout-uni-picker-meta">
                  {uCart.university.nameTh} · {qty} ตัว · {formatThb(subtotal)}
                </span>
              </span>
              <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
            </Link>
          );
        })}
      </div>

      <Link href="/cart" className="btn btn-secondary btn-sm is-thai">
        กลับไปดูตะกร้าสินค้าทั้งหมด
      </Link>
    </div>
  );
}
