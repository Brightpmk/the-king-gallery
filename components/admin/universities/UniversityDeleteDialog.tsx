"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import type { AdminUniversityRecord } from "@/lib/server/supabase/university-admin-repository";

type UniversityDeleteDialogProps = {
  university: AdminUniversityRecord;
  onClose: () => void;
  onDeleted: (message: string) => Promise<void>;
};

/**
 * Two-stage destructive confirmation modal per PROJECT_SPEC.md Section 2 & 6:
 * Stage 1 displays exact affected descendant counts (collections, products,
 * pickup points) and explains that historical orders remain preserved.
 * Stage 2 requires typing the university's exact slug before enabling deletion.
 */
export function UniversityDeleteDialog({
  university,
  onClose,
  onDeleted
}: UniversityDeleteDialogProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [confirmSlug, setConfirmSlug] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deleting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [deleting, onClose]);

  const slugMatches = confirmSlug.trim() === university.slug;

  async function handleConfirmDelete() {
    if (!slugMatches) {
      return;
    }

    setDeleting(true);
    setError("");

    try {
      const response = await fetch(`/api/admin/universities/${university.id}`, {
        method: "DELETE"
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || "Unable to delete university.");
        return;
      }

      await onDeleted(`Permanently deleted "${university.nameEn}".`);
      onClose();
    } catch {
      setError("Network error while deleting university.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-university-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !deleting) {
          onClose();
        }
      }}
    >
      <div className="admin-modal">
        <div className="admin-modal-head">
          <div>
            <p className="eyebrow">
              Permanent Delete — Step {step} of 2
            </p>
            <h2 id="delete-university-title">Delete {university.nameEn}?</h2>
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
          <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
            <AlertTriangle
              size={18}
              strokeWidth={1.75}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: "2px" }}
            />
            <span>
              Deleting this university permanently cascades to its catalog
              collections, products, product galleries, and pickup points.
              Historical customer order snapshots are never deleted or altered.
            </span>
          </div>
        </div>

        <div>
          <p className="admin-label" style={{ marginBottom: "8px" }}>
            Affected catalog records
          </p>
          <div className="admin-delete-counts">
            <div className="admin-delete-count-box">
              <strong>{university.collectionCount}</strong>
              <span>Collections</span>
            </div>
            <div className="admin-delete-count-box">
              <strong>{university.productCount}</strong>
              <span>Products</span>
            </div>
            <div className="admin-delete-count-box">
              <strong>{university.pickupPointCount}</strong>
              <span>Pickup Points</span>
            </div>
          </div>
        </div>

        {step === 2 ? (
          <div className="admin-field">
            <label htmlFor="confirm-delete-slug" className="admin-label">
              Type <code className="uni-slug-chip">{university.slug}</code> to
              confirm permanent deletion
            </label>
            <input
              id="confirm-delete-slug"
              type="text"
              className="admin-input"
              placeholder={university.slug}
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
