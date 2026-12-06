"use client";

import { useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";

type UniversitySwitchModalProps = {
  currentUniversityName: string;
  targetUniversityName: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export function UniversitySwitchModal({
  currentUniversityName,
  targetUniversityName,
  confirmLabel = "ล้างตะกร้าเดิมและดำเนินการต่อ",
  onCancel,
  onConfirm
}: UniversitySwitchModalProps) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onCancel]);

  return (
    <div
      className="store-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="uni-switch-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div className="store-modal">
        <div className="store-modal-head">
          <div>
            <p className="eyebrow">Switch Campus Confirmation</p>
            <h2 id="uni-switch-title" className="display-md">
              ต้องการเปลี่ยนมหาวิทยาลัยหรือไม่?
            </h2>
          </div>
          <button
            type="button"
            className="btn-ghost-inline"
            aria-label="ยกเลิก"
            onClick={onCancel}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="store-notice store-notice-warn">
          <AlertTriangle
            size={18}
            strokeWidth={1.75}
            aria-hidden="true"
            style={{ flexShrink: 0, marginTop: "2px" }}
          />
          <p className="th-body flush-bottom">
            ตะกร้าปัจจุบันมีสินค้าของ{" "}
            <strong>{currentUniversityName}</strong> อยู่
            เนื่องจากแต่ละคำสั่งซื้อสามารถสั่งได้เฉพาะภายในมหาวิทยาลัยเดียวกัน
            หากเปลี่ยนเป็น <strong>{targetUniversityName}</strong>{" "}
            ระบบจะล้างรายการและข้อมูลสกรีนที่ร่างไว้ในตะกร้าเดิมทั้งหมด
          </p>
        </div>

        <div className="store-modal-actions">
          <button
            type="button"
            className="btn-secondary th-cta"
            onClick={onCancel}
          >
            เก็บตะกร้าเดิมไว้
          </button>
          <button
            type="button"
            className="btn-primary th-cta"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
