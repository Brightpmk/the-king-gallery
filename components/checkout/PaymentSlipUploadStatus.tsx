"use client";

import type { PaymentSlipUpload } from "./usePaymentSlipUpload";

export function PaymentSlipUploadStatus({
  status,
  onRetry
}: {
  status: PaymentSlipUpload["status"];
  onRetry: () => void;
}) {
  if (status === "uploading") return <p role="status">กำลังอัปโหลดสลิป…</p>;
  if (status === "ready") return <p role="status">อัปโหลดสลิปแล้ว</p>;
  return (
    <div className="upload-actions">
      <span role="status">สลิปยังไม่พร้อม กรุณาอัปโหลดอีกครั้ง</span>
      <button type="button" className="btn btn-quiet is-thai" onClick={onRetry}>
        ลองอัปโหลดอีกครั้ง
      </button>
    </div>
  );
}
