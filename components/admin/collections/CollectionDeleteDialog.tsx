"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import type { AdminCollectionRecord } from "@/lib/server/supabase/collection-admin-repository";

type CollectionDeleteDialogProps = {
  collection: AdminCollectionRecord;
  onClose: () => void;
  onDeleted: (message: string) => Promise<void>;
};

export function CollectionDeleteDialog({
  collection,
  onClose,
  onDeleted
}: CollectionDeleteDialogProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [confirmSlug, setConfirmSlug] = useState("");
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

  const slugMatches = confirmSlug.trim() === collection.slug;

  async function handleConfirmDelete() {
    if (!slugMatches) return;
    setDeleting(true);
    setError("");

    try {
      const response = await fetch(`/api/admin/collections/${collection.id}`, {
        method: "DELETE"
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || "Unable to delete collection.");
        return;
      }

      await onDeleted(`Permanently deleted collection "${collection.name}".`);
      onClose();
    } catch {
      setError("Network error while deleting collection.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-collection-title"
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
            <h2 id="delete-collection-title">Delete {collection.name}?</h2>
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
              Deleting this collection permanently cascades to all of its
              products, product galleries, and size surcharges. Historical
              customer orders remain completely intact.
            </span>
          </div>
        </div>

        <div className="admin-delete-counts admin-delete-counts-single">
          <div className="admin-delete-count-box">
            <strong>{collection.productCount}</strong>
            <span>Products to be removed</span>
          </div>
        </div>

        {step === 2 ? (
          <div className="admin-field">
            <label htmlFor="confirm-col-slug" className="admin-label">
              Type <code className="uni-slug-chip">{collection.slug}</code> to
              confirm permanent deletion
            </label>
            <input
              id="confirm-col-slug"
              type="text"
              className="admin-input"
              placeholder={collection.slug}
              autoFocus
              value={confirmSlug}
              onChange={(event) => setConfirmSlug(event.target.value)}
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
              disabled={!slugMatches || deleting}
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
