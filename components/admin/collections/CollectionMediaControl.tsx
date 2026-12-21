"use client";

import Image from "next/image";
import { useRef, useState, type ChangeEvent } from "react";
import { ImageIcon, Trash2, Upload } from "lucide-react";
import { optimizeAdminImageForUpload } from "@/lib/media/client-image-optimizer";
import { validatePublicImageClientFile } from "@/lib/media/limits";
import type { AdminCollectionRecord } from "@/lib/server/supabase/collection-admin-repository";

type CollectionMediaSlot = "cover" | "size_chart";

type CollectionMediaControlProps = {
  collectionId: string;
  collectionName: string;
  slot: CollectionMediaSlot;
  currentUrl: string | null;
  disabled?: boolean;
  onUpdated: (
    message: string,
    updated?: AdminCollectionRecord
  ) => void | Promise<void>;
};

export function CollectionMediaControl({
  collectionId,
  collectionName,
  slot,
  currentUrl,
  disabled = false,
  onUpdated
}: CollectionMediaControlProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const label =
    slot === "cover" ? "Collection Cover" : "Size Chart Illustration (Optional)";

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!selected) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      let fileToUpload: File = selected;
      if (slot === "cover") {
        const optimized = await optimizeAdminImageForUpload(selected);
        if (!optimized.ok) {
          setError(optimized.message);
          return;
        }
        fileToUpload = optimized.file;
      } else {
        // Size charts preserve crisp measurement legibility without lossy downscaling
        // when already within the 4.4 MB ceiling.
        const check = validatePublicImageClientFile(selected);
        if (!check.ok) {
          setError(check.message);
          return;
        }
      }

      const formData = new FormData();
      formData.append("slot", slot);
      formData.append("file", fileToUpload);

      const response = await fetch(
        `/api/admin/collections/${collectionId}/media`,
        {
          method: "POST",
          body: formData
        }
      );

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        collection?: AdminCollectionRecord;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || `Unable to upload ${label.toLowerCase()}.`);
        return;
      }

      await onUpdated(
        `Updated ${label.toLowerCase()} for "${collectionName}".`,
        payload.collection
      );
    } catch {
      setError("Network error while uploading collection media.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setBusy(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/collections/${collectionId}/media?slot=${slot}`,
        { method: "DELETE" }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        collection?: AdminCollectionRecord;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || `Unable to remove ${label.toLowerCase()}.`);
        return;
      }

      await onUpdated(
        `Removed ${label.toLowerCase()} for "${collectionName}".`,
        payload.collection
      );
    } catch {
      setError("Network error while removing collection media.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="uni-artwork-slot">
      <div className="uni-title-row">
        <span className="admin-label">{label}</span>
        <span className="caption">
          {slot === "cover"
            ? "Auto-optimized WebP"
            : "Lossless PNG/WebP/JPG (<= 4.4 MB)"}
        </span>
      </div>

      <div
        className="uni-artwork-preview"
        data-slot={slot === "cover" ? "cover" : "logo"}
      >
        {currentUrl ? (
          <Image
            src={currentUrl}
            alt={`${collectionName} ${label}`}
            fill
            sizes="(max-width: 640px) 100vw, 480px"
            unoptimized
            data-media-preserve="true"
          />
        ) : (
          <div className="uni-artwork-empty">
            <ImageIcon size={20} strokeWidth={1.5} aria-hidden="true" />
            <span>No {label.toLowerCase()} uploaded</span>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label={`Upload ${label} for ${collectionName}`}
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
            {busy ? "Uploading…" : currentUrl ? "Replace" : "Upload"}
          </span>
        </button>

        {currentUrl ? (
          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-danger"
            disabled={disabled || busy}
            onClick={handleRemove}
          >
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Remove</span>
          </button>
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
