"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/CartProvider";
import { UniversitySwitchModal } from "@/components/storefront/UniversitySwitchModal";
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

  return (
    <>
      <div
        className="form-notice"
        role="status"
        style={{ marginBottom: "24px" }}
      >
        <div style={{ display: "grid", gap: "12px", flex: 1 }}>
          <p className="flush-bottom" style={{ margin: 0 }}>
            คุณมีสินค้าของ <strong>{cart.university.nameEn}</strong> ({totalQuantity}{" "}
            ตัว) อยู่ในตะกร้า
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
            <Link
              href={`/shop/${cart.university.slug}`}
              className="btn btn-secondary btn-sm is-thai"
            >
              กลับไปที่ {cart.university.nameEn}
            </Link>
            <button
              type="button"
              className="btn btn-quiet btn-sm is-thai"
              onClick={() => setConfirmOpen(true)}
            >
              ล้างตะกร้าเดิมเพื่อสั่ง {viewingUniversity.nameEn}
            </button>
          </div>
        </div>
      </div>

      {confirmOpen ? (
        <UniversitySwitchModal
          currentUniversityName={`${cart.university.nameEn} (${cart.university.nameTh})`}
          targetUniversityName={`${viewingUniversity.nameEn} (${viewingUniversity.nameTh})`}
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
