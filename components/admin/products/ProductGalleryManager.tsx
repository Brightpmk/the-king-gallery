"use client";

import Image from "next/image";
import { useRef, useState, type ChangeEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ImageIcon,
  RefreshCw,
  Star,
  Trash2,
  Upload
} from "lucide-react";
import type { ProductImage } from "@/lib/domain/catalog";
import { optimizeAdminImageForUpload } from "@/lib/media/client-image-optimizer";
import type { AdminProductRecord } from "@/lib/server/supabase/product-admin-repository";

type ProductGalleryManagerProps = {
  productUuid: string;
  productName: string;
  images: ProductImage[];
  disabled?: boolean;
  onUpdated: (
    message: string,
    updated?: AdminProductRecord
  ) => void | Promise<void>;
};

export function ProductGalleryManager({
  productUuid,
  productName,
  images,
  disabled = false,
  onUpdated
}: ProductGalleryManagerProps) {
  const multiInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);

  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [draggedUrl, setDraggedUrl] = useState<string | null>(null);
  const [dragOverUrl, setDragOverUrl] = useState<string | null>(null);

  const isBusy = disabled || busyLabel !== null;

  async function handleMultiUpload(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (selected.length === 0) return;

    setError("");
    const failures: string[] = [];
    let uploadedCount = 0;
    let latestProduct: AdminProductRecord | undefined;

    try {
      for (let idx = 0; idx < selected.length; idx += 1) {
        const file = selected[idx];
        if (!file) continue;

        setBusyLabel(`Uploading ${idx + 1} of ${selected.length}…`);
        const optimized = await optimizeAdminImageForUpload(file);
        if (!optimized.ok) {
          failures.push(`${file.name}: ${optimized.message}`);
          continue;
        }

        const formData = new FormData();
        formData.append("files", optimized.file);

        const response = await fetch(`/api/admin/products/${productUuid}/images`, {
          method: "POST",
          body: formData
        });
        const payload = (await response.json().catch(() => ({}))) as {
          ok?: boolean;
          product?: AdminProductRecord;
          message?: string;
        };

        if (!response.ok || !payload.ok) {
          failures.push(
            `${file.name}: ${payload.message || "Upload failed."}`
          );
          continue;
        }

        if (payload.product) {
          latestProduct = payload.product;
        }
        uploadedCount += 1;
      }

      if (uploadedCount > 0) {
        await onUpdated(
          `Uploaded ${uploadedCount} image${uploadedCount > 1 ? "s" : ""} to "${productName}".`,
          latestProduct
        );
      }

      if (failures.length > 0) {
        setError(failures.join(" | "));
      }
    } catch {
      setError("Network error while uploading gallery images.");
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleReplaceSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    const targetId = replaceTargetId;
    setReplaceTargetId(null);

    if (!file || !targetId) return;

    setError("");
    setBusyLabel("Replacing image…");

    try {
      const optimized = await optimizeAdminImageForUpload(file);
      if (!optimized.ok) {
        setError(optimized.message);
        return;
      }

      const formData = new FormData();
      formData.append("file", optimized.file);

      const response = await fetch(
        `/api/admin/products/${productUuid}/images/${targetId}`,
        {
          method: "PUT",
          body: formData
        }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        product?: AdminProductRecord;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || "Unable to replace gallery image.");
        return;
      }

      await onUpdated(
        `Replaced gallery image for "${productName}".`,
        payload.product
      );
    } catch {
      setError("Network error while replacing gallery image.");
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleDeleteImage(image: ProductImage) {
    setError("");
    setBusyLabel("Removing image…");

    try {
      const response = await fetch(
        `/api/admin/products/${productUuid}/images/${image.id}`,
        { method: "DELETE" }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        product?: AdminProductRecord;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || "Unable to delete gallery image.");
        return;
      }

      await onUpdated(
        `Removed gallery image from "${productName}".`,
        payload.product
      );
    } catch {
      setError("Network error while removing gallery image.");
    } finally {
      setBusyLabel(null);
    }
  }

  async function commitGalleryOrder(orderedUrls: string[], message: string) {
    setError("");
    setBusyLabel("Updating gallery order…");

    try {
      const response = await fetch(
        `/api/admin/products/${productUuid}/images/reorder`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderedImageUrls: orderedUrls })
        }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        product?: AdminProductRecord;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || "Unable to reorder gallery.");
        return;
      }

      await onUpdated(message, payload.product);
    } catch {
      setError("Network error while updating gallery order.");
    } finally {
      setBusyLabel(null);
    }
  }

  function moveImage(fromIndex: number, toIndex: number) {
    if (toIndex < 0 || toIndex >= images.length || fromIndex === toIndex) {
      return;
    }
    const next = images.map((img) => img.imageUrl);
    const [moved] = next.splice(fromIndex, 1);
    if (!moved) return;
    next.splice(toIndex, 0, moved);
    void commitGalleryOrder(
      next,
      toIndex === 0
        ? `Updated cover image for "${productName}".`
        : `Reordered gallery for "${productName}".`
    );
  }

  function handleDropOnUrl(targetUrl: string) {
    if (!draggedUrl || draggedUrl === targetUrl) {
      setDraggedUrl(null);
      setDragOverUrl(null);
      return;
    }
    const fromIndex = images.findIndex((img) => img.imageUrl === draggedUrl);
    const toIndex = images.findIndex((img) => img.imageUrl === targetUrl);
    setDraggedUrl(null);
    setDragOverUrl(null);
    if (fromIndex !== -1 && toIndex !== -1) {
      moveImage(fromIndex, toIndex);
    }
  }

  return (
    <div className="gallery-section">
      <div className="gallery-header">
        <div>
          <span className="admin-label">
            Product Gallery ({images.length})
          </span>
          <p className="caption flush-bottom">
            First image is the storefront cover. Drag thumbnails or use arrows
            to reorder.
          </p>
        </div>

        <input
          ref={multiInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          aria-label={`Upload images for ${productName}`}
          onChange={handleMultiUpload}
          disabled={isBusy}
        />

        <input
          ref={replaceInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={`Replace gallery image for ${productName}`}
          onChange={handleReplaceSelect}
          disabled={isBusy}
        />

        <button
          type="button"
          className="admin-btn admin-btn-sm"
          disabled={isBusy}
          onClick={() => multiInputRef.current?.click()}
        >
          <Upload size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>{busyLabel ?? "Upload Images"}</span>
        </button>
      </div>

      {error ? (
        <p className="admin-field-error" role="alert">
          {error}
        </p>
      ) : null}

      {images.length === 0 ? (
        <div className="gallery-empty">
          <ImageIcon size={20} strokeWidth={1.5} aria-hidden="true" />
          <span className="caption">
            No gallery images yet. Upload one or more JPEG/PNG/WebP photos.
          </span>
        </div>
      ) : (
        <div className="gallery-grid">
          {images.map((image, index) => {
            const isCover = index === 0;

            return (
              <div
                key={image.id}
                className="gallery-card"
                draggable={!isBusy && images.length > 1}
                data-dragging={draggedUrl === image.imageUrl ? "true" : "false"}
                data-drag-over={
                  dragOverUrl === image.imageUrl ? "true" : "false"
                }
                onDragStart={(event) => {
                  setDraggedUrl(image.imageUrl);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", image.imageUrl);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (dragOverUrl !== image.imageUrl) {
                    setDragOverUrl(image.imageUrl);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverUrl === image.imageUrl) {
                    setDragOverUrl(null);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  handleDropOnUrl(image.imageUrl);
                }}
                onDragEnd={() => {
                  setDraggedUrl(null);
                  setDragOverUrl(null);
                }}
              >
                <div className="gallery-thumb">
                  <Image
                    src={image.imageUrl}
                    alt={`${productName} image ${index + 1}`}
                    fill
                    sizes="(max-width: 640px) 50vw, 220px"
                    unoptimized
                    data-media-preserve="true"
                  />
                  {isCover ? (
                    <span className="gallery-cover-badge">Cover</span>
                  ) : (
                    <span className="gallery-order-badge">#{index + 1}</span>
                  )}
                </div>

                <div className="gallery-card-actions">
                  {!isCover ? (
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-icon"
                      aria-label={`Set image ${index + 1} as cover`}
                      title="Set as cover"
                      disabled={isBusy}
                      onClick={() => moveImage(index, 0)}
                    >
                      <Star size={14} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  ) : null}

                  <button
                    type="button"
                    className="admin-btn admin-btn-sm admin-btn-icon"
                    aria-label={`Move image ${index + 1} left`}
                    title="Move left"
                    disabled={isBusy || index === 0}
                    onClick={() => moveImage(index, index - 1)}
                  >
                    <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    className="admin-btn admin-btn-sm admin-btn-icon"
                    aria-label={`Move image ${index + 1} right`}
                    title="Move right"
                    disabled={isBusy || index === images.length - 1}
                    onClick={() => moveImage(index, index + 1)}
                  >
                    <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    className="admin-btn admin-btn-sm admin-btn-icon"
                    aria-label={`Replace image ${index + 1}`}
                    title="Replace image"
                    disabled={isBusy}
                    onClick={() => {
                      setReplaceTargetId(image.id);
                      replaceInputRef.current?.click();
                    }}
                  >
                    <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    className="admin-btn admin-btn-sm admin-btn-danger admin-btn-icon"
                    aria-label={`Delete image ${index + 1}`}
                    title="Delete image"
                    disabled={isBusy}
                    onClick={() => handleDeleteImage(image)}
                  >
                    <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
