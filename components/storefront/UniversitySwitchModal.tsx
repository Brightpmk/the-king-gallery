"use client";

import { useEffect } from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { LUXURY_EASE } from "@/components/storefront/StorefrontMotion";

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
    <motion.div
      className="store-dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="uni-switch-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: LUXURY_EASE }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <motion.div
        className="size-chart-dialog confirm-dialog"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: LUXURY_EASE }}
      >
        <header className="size-chart-header">
          <div>
            <h2 id="uni-switch-title">ต้องการเปลี่ยนมหาวิทยาลัยหรือไม่?</h2>
            <p className="size-chart-sub">Switch University</p>
          </div>
          <button
            className="size-chart-close"
            type="button"
            aria-label="Cancel"
            onClick={onCancel}
          >
            <X size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </header>

        <div className="size-chart-body">
          <div className="form-notice is-warn">
            <p className="th-body flush-bottom">
              ตะกร้าปัจจุบันมีสินค้าของ{" "}
              <strong>{currentUniversityName}</strong> อยู่
              แต่ละคำสั่งซื้อสามารถสั่งได้เฉพาะภายในมหาวิทยาลัยเดียวกัน
              หากเปลี่ยนเป็น <strong>{targetUniversityName}</strong>{" "}
              ระบบจะล้างรายการและข้อมูลสกรีนที่ร่างไว้ในตะกร้าเดิมทั้งหมด
            </p>
          </div>
        </div>

        <footer
          className="size-chart-footer"
          style={{ justifyContent: "flex-end", gap: "10px" }}
        >
          <button
            type="button"
            className="btn btn-secondary btn-sm is-thai"
            onClick={onCancel}
          >
            เก็บตะกร้าเดิมไว้
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm is-thai"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}
