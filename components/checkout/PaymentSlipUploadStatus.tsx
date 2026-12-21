"use client";

import type { PaymentSlipUpload } from "./usePaymentSlipUpload";

export function PaymentSlipUploadStatus({
  upload,
  onRetry,
  showIdlePrompt = false
}: {
  upload: PaymentSlipUpload;
  onRetry: () => void;
  showIdlePrompt?: boolean;
}) {
  if (upload.status === "optimizing") {
    return (
      <p className="upload-status" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <span>กำลังปรับขนาดและเตรียมอัปโหลดสลิป…</span>
      </p>
    );
  }

  if (upload.status === "uploading") {
    return (
      <p className="upload-status" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <span>กำลังอัปโหลดสลิปการโอนเงิน…</span>
      </p>
    );
  }

  if (upload.status === "ready") {
    return (
      <p className="upload-status is-ok" role="status" aria-live="polite">
        อัปโหลดสลิปเรียบร้อยแล้ว
      </p>
    );
  }

  if (upload.status === "failed") {
    return (
      <div className="upload-status is-error" role="alert">
        <span>
          {upload.errorMessage ||
            "อัปโหลดสลิปไม่สำเร็จ กรุณาลองอัปโหลดอีกครั้ง"}
        </span>
        <button
          type="button"
          className="btn btn-secondary btn-sm is-thai"
          onClick={onRetry}
        >
          ลองอัปโหลดอีกครั้ง
        </button>
      </div>
    );
  }

  if (!showIdlePrompt) {
    return null;
  }

  return (
    <div className="upload-status is-error" role="status">
      <span>สลิปยังไม่พร้อมสำหรับการยืนยัน กรุณาอัปโหลดอีกครั้ง</span>
      <button
        type="button"
        className="btn btn-secondary btn-sm is-thai"
        onClick={onRetry}
      >
        อัปโหลดสลิปอีกครั้ง
      </button>
    </div>
  );
}
