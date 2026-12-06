"use client";

import Link from "next/link";
import { useState } from "react";
import { Info } from "lucide-react";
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
      <div className="container" style={{ paddingTop: "16px" }}>
        <div className="store-notice" role="status">
          <Info
            size={18}
            strokeWidth={1.75}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: "3px" }}
          />
          <div style={{ display: "grid", gap: "8px", flex: 1 }}>
            <p className="th-helper flush-bottom">
              คุณมีสินค้าของ <strong>{cart.university.nameTh}</strong> ({totalQuantity}{" "}
              ตัว) อยู่ในตะกร้า สามารถกลับไปเลือกคอลเลกชันในมหาวิทยาลัยเดิม
              หรือล้างตะกร้าเพื่อเริ่มสั่งซื้อของ{" "}
              <strong>{viewingUniversity.nameTh}</strong>
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              <Link
                href={`/shop/${cart.university.slug}`}
                className="btn-secondary"
                style={{ minHeight: "36px", padding: "0 12px", fontSize: "0.8125rem" }}
              >
                กลับไปที่ {cart.university.nameEn}
              </Link>
              <button
                type="button"
                className="btn-ghost-inline"
                onClick={() => setConfirmOpen(true)}
              >
                ล้างตะกร้าเดิมเพื่อสั่งมหาวิทยาลัยนี้
              </button>
            </div>
          </div>
        </div>
      </div>

      {confirmOpen ? (
        <UniversitySwitchModal
          currentUniversityName={`${cart.university.nameTh} (${cart.university.nameEn})`}
          targetUniversityName={`${viewingUniversity.nameTh} (${viewingUniversity.nameEn})`}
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
