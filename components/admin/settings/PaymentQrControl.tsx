"use client";

import Image from "next/image";
import { useRef, useState, type ChangeEvent } from "react";
import { QrCode, Trash2, Upload } from "lucide-react";
import type { StoreSettings } from "@/lib/domain/catalog";
import { validatePublicImageClientFile } from "@/lib/media/limits";

type PaymentQrControlProps = {
  currentUrl: string | null;
  disabled?: boolean;
  onUpdated: (settings: StoreSettings, message: string) => void;
};

export function PaymentQrControl({
  currentUrl,
  disabled = false,
  onUpdated
}: PaymentQrControlProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState("");

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!selected) {
      return;
    }

    setError("");
    setConfirmRemove(false);

    // Preserve lossless QR scannability without browser canvas recompression.
    const check = validatePublicImageClientFile(selected);
    if (!check.ok) {
      setError(check.message);
      return;
    }

    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("file", selected);

      const response = await fetch("/api/admin/settings/payment-qr", {
        method: "POST",
        body: formData
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        settings?: StoreSettings;
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.settings) {
        setError(payload.message || "Unable to upload payment QR image.");
        return;
      }

      onUpdated(
        payload.settings,
        currentUrl
          ? "Replaced payment QR image."
          : "Uploaded payment QR image."
      );
    } catch {
      setError("Network error while uploading payment QR image.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/admin/settings/payment-qr", {
        method: "DELETE"
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        settings?: StoreSettings;
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.settings) {
        setError(payload.message || "Unable to remove payment QR image.");
        return;
      }

      setConfirmRemove(false);
      onUpdated(payload.settings, "Removed payment QR image.");
    } catch {
      setError("Network error while removing payment QR image.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-qr-box">
      <div className="uni-title-row">
        <span className="admin-label">PromptPay / Bank Payment QR</span>
        <span className="caption">Lossless PNG/WEBP/JPG (&lt;= 4.4 MB)</span>
      </div>

      <div className="settings-qr-frame">
        {currentUrl ? (
          <Image
            src={currentUrl}
            alt="Merchant payment QR code"
            fill
            sizes="240px"
            unoptimized
            data-media-preserve="true"
          />
        ) : (
          <div className="uni-artwork-empty">
            <QrCode size={28} strokeWidth={1.5} aria-hidden="true" />
            <span>No payment QR uploaded</span>
          </div>
        )}
      </div>

      <p className="caption flush-bottom">
        Uploaded losslessly without recompression and displayed on a crisp light
        surface so customers can scan reliably across mobile and desktop screens.
      </p>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label="Upload payment QR image"
        onChange={handleFileSelect}
        disabled={disabled || busy}
      />

      <div className="uni-artwork-controls">
        <button
          type="button"
          className="admin-btn admin-btn-sm"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>
            {busy ? "Uploading…" : currentUrl ? "Replace QR" : "Upload QR"}
          </span>
        </button>

        {currentUrl && !confirmRemove ? (
          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-danger"
            disabled={disabled || busy}
            onClick={() => setConfirmRemove(true)}
          >
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Remove QR</span>
          </button>
        ) : null}

        {currentUrl && confirmRemove ? (
          <>
            <button
              type="button"
              className="admin-btn admin-btn-sm admin-btn-danger"
              disabled={disabled || busy}
              onClick={handleRemove}
            >
              <span>{busy ? "Removing…" : "Confirm Remove"}</span>
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-sm"
              disabled={disabled || busy}
              onClick={() => setConfirmRemove(false)}
            >
              <span>Cancel</span>
            </button>
          </>
        ) : null}
      </div>

      {error ? (
        <p className="admin-field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
