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
          <span className="campus-notice-dot" aria-hidden="true" />
          <span>
            ตะกร้ามีสินค้า <strong>{cartUniLabel}</strong> ({totalQuantity} ตัว)
            <span className="campus-notice-sep" aria-hidden="true">
              {" "}
              ·{" "}
            </span>
            <span className="campus-notice-rule">
              สั่งได้ครั้งละ 1 มหาวิทยาลัย
            </span>
          </span>
        </p>

        <div className="campus-notice-actions">
          <Link
            href={`/shop/${cart.university.slug}`}
            className="campus-notice-link is-primary"
          >
            กลับไปที่ {cartUniLabel}
          </Link>
          <span className="campus-notice-divider" aria-hidden="true">
            /
          </span>
          <button
            type="button"
            className="campus-notice-link"
            onClick={() => setConfirmOpen(true)}
          >
            เปลี่ยนเป็น {viewingUniLabel}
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
