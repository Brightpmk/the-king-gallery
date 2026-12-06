"use client";

import Image from "next/image";
import { useRef, useState, type ChangeEvent } from "react";
import { ImageIcon, Trash2, Upload } from "lucide-react";
import { optimizeAdminImageForUpload } from "@/lib/media/client-image-optimizer";

type ArtworkSlot = "logo" | "cover";

type UniversityArtworkControlProps = {
  universityId: string;
  universityName: string;
  slot: ArtworkSlot;
  currentUrl: string | null;
  disabled?: boolean;
  onUpdated: (message: string) => Promise<void>;
};

export function UniversityArtworkControl({
  universityId,
  universityName,
  slot,
  currentUrl,
  disabled = false,
  onUpdated
}: UniversityArtworkControlProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const label = slot === "logo" ? "University Logo" : "Cover Image";

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!selected) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      const optimized = await optimizeAdminImageForUpload(selected);
      if (!optimized.ok) {
        setError(optimized.message);
        return;
      }

      const formData = new FormData();
      formData.append("slot", slot);
      formData.append("file", optimized.file);

      const response = await fetch(
        `/api/admin/universities/${universityId}/artwork`,
        {
          method: "POST",
          body: formData
        }
      );

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || `Unable to upload ${label.toLowerCase()}.`);
        return;
      }

      await onUpdated(`Updated ${label.toLowerCase()} for "${universityName}".`);
    } catch {
      setError("Network error while uploading artwork.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setBusy(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/universities/${universityId}/artwork?slot=${slot}`,
        { method: "DELETE" }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || `Unable to remove ${label.toLowerCase()}.`);
        return;
      }

      await onUpdated(`Removed ${label.toLowerCase()} for "${universityName}".`);
    } catch {
      setError("Network error while removing artwork.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="uni-artwork-slot">
      <div className="uni-title-row">
        <span className="admin-label">{label}</span>
        <span className="caption">
          {slot === "logo" ? "PNG/WebP/JPG" : "Landscape recommended"}
        </span>
      </div>

      <div className="uni-artwork-preview" data-slot={slot}>
        {currentUrl ? (
          <Image
            src={currentUrl}
            alt={`${universityName} ${label}`}
            fill
            sizes="(max-width: 640px) 100vw, 480px"
            unoptimized
            data-media-preserve="true"
          />
        ) : (
          <div className="uni-artwork-empty">
            <ImageIcon size={20} strokeWidth={1.5} aria-hidden="true" />
            <span>No {slot} uploaded</span>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label={`Upload ${label} for ${universityName}`}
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
