"use client";

import { useEffect, useId } from "react";

type KgSwitchDialogProps = {
  currentCampus: string;
  nextCampus: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Confirms replacing a cart that belongs to a different campus. */
export function KgSwitchDialog({
  currentCampus,
  nextCampus,
  confirmLabel,
  onConfirm,
  onCancel
}: KgSwitchDialogProps) {
  const titleId = useId();

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onCancel]);

  return (
    <div
      className="kg-dialog-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div className="kg-dialog">
        <h2 id={titleId} className="kg-dialog-title">
          One campus per order
        </h2>
        <p className="kg-dialog-text kg-th">
          ตะกร้าของคุณมีสินค้าของ {currentCampus} หนึ่งออเดอร์สั่งได้เพียงหนึ่ง
          มหาวิทยาลัย หากต้องการสั่ง {nextCampus} ต้องล้างตะกร้าเดิมก่อน
        </p>
        <div className="kg-dialog-actions">
          <button
            type="button"
            className="kg-btn kg-btn-solid"
            onClick={onConfirm}
            autoFocus
          >
            {confirmLabel}
          </button>
          <button type="button" className="kg-btn kg-btn-line" onClick={onCancel}>
            Keep current cart
          </button>
        </div>
      </div>
    </div>
  );
}
