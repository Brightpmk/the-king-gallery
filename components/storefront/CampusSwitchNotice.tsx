"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/CartProvider";
import { UniversitySwitchModal } from "@/components/storefront/UniversitySwitchModal";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";
import type { StoreUniversity } from "@/lib/storefront/types";

export function CampusSwitchNotice({
  viewingUniversity
}: {
  viewingUniversity: StoreUniversity;
}) {
  const { hydrated, cart, totalQuantity, clearCart } = useCart();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (
    !hydrated ||
    totalQuantity === 0 ||
    !cart.university ||
    cart.university.id === viewingUniversity.id
  ) {
    return null;
  }

  const cartUniLabel = formatEditorialTitle(cart.university.nameEn);
  const viewingUniLabel = formatEditorialTitle(viewingUniversity.nameEn);

  return (
    <>
      <div className="campus-notice-bar" role="status">
        <p className="campus-notice-text">
          ในตะกร้ามีสินค้าของ <strong>{cartUniLabel}</strong> ({totalQuantity}{" "}
          ตัว) — แต่ละคำสั่งซื้อสั่งได้ครั้งละ 1 มหาวิทยาลัย
        </p>
        <div className="campus-notice-actions">
          <Link
            href={`/shop/${cart.university.slug}`}
            className="btn btn-secondary btn-sm is-thai"
          >
            กลับไปที่ {cartUniLabel}
          </Link>
          <button
            type="button"
            className="btn btn-quiet btn-sm is-thai"
            onClick={() => setConfirmOpen(true)}
          >
            ล้างตะกร้าเพื่อสั่ง {viewingUniLabel}
          </button>
        </div>
      </div>

      {confirmOpen ? (
        <UniversitySwitchModal
          currentUniversityName={`${cartUniLabel} (${cart.university.nameTh})`}
          targetUniversityName={`${viewingUniLabel} (${viewingUniversity.nameTh})`}
          confirmLabel="ยืนยันล้างตะกร้าเดิม"
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => {
            clearCart();
            setConfirmOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
