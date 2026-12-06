"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import type { AdminProductRecord } from "@/lib/server/supabase/product-admin-repository";

type ProductDeleteDialogProps = {
  product: AdminProductRecord;
  onClose: () => void;
  onDeleted: (message: string) => Promise<void>;
};

export function ProductDeleteDialog({
  product,
  onClose,
  onDeleted
}: ProductDeleteDialogProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [confirmId, setConfirmId] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deleting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleting, onClose]);

  const idMatches = confirmId.trim() === product.productId;

  async function handleConfirmDelete() {
    if (!idMatches) return;
    setDeleting(true);
    setError("");

    try {
      const response = await fetch(`/api/admin/products/${product.id}`, {
        method: "DELETE"
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || "Unable to delete product.");
        return;
      }

      await onDeleted(
        `Permanently deleted product "${product.name} (${product.color})".`
      );
      onClose();
    } catch {
      setError("Network error while deleting product.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-product-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !deleting) {
          onClose();
        }
      }}
    >
      <div className="admin-modal">
        <div className="admin-modal-head">
          <div>
            <p className="eyebrow">Permanent Delete — Step {step} of 2</p>
            <h2 id="delete-product-title">
              Delete {product.name} ({product.color})?
            </h2>
          </div>
          <button
            type="button"
            className="admin-btn admin-btn-ghost admin-btn-icon"
            aria-label="Close dialog"
            onClick={onClose}
            disabled={deleting}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="admin-alert admin-alert-warn">
          <div className="admin-inline-alert-row">
            <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>
              Deleting this product removes its catalog record and unreferenced
              gallery images. Historical customer orders and order item
              snapshots are never deleted or modified.
            </span>
          </div>
        </div>

        <div className="admin-delete-counts admin-delete-counts-single">
          <div className="admin-delete-count-box">
            <strong>{product.images.length}</strong>
            <span>Gallery images linked</span>
          </div>
        </div>

        {step === 2 ? (
          <div className="admin-field">
            <label htmlFor="confirm-prod-id" className="admin-label">
              Type <code className="uni-slug-chip">{product.productId}</code> to
              confirm permanent deletion
            </label>
            <input
              id="confirm-prod-id"
              type="text"
              className="admin-input"
              placeholder={product.productId}
              autoFocus
              value={confirmId}
              onChange={(event) => setConfirmId(event.target.value)}
            />
          </div>
        ) : null}

        {error ? (
          <div className="admin-alert admin-alert-bad" role="alert">
            <span>{error}</span>
          </div>
        ) : null}

        <div className="admin-modal-actions">
          <button
            type="button"
            className="admin-btn"
            onClick={onClose}
            disabled={deleting}
          >
            Cancel
          </button>
          {step === 1 ? (
            <button
              type="button"
              className="admin-btn admin-btn-danger"
              onClick={() => setStep(2)}
            >
              Continue to Final Confirmation
            </button>
          ) : (
            <button
              type="button"
              className="admin-btn admin-btn-danger"
              disabled={!idMatches || deleting}
              onClick={handleConfirmDelete}
            >
              <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{deleting ? "Deleting…" : "Permanently Delete"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
