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
 * Simple two-step destructive confirmation modal:
 * Step 1 clearly identifies the university, affected cascade counts, and
 * historical order preservation.
 * Step 2 confirms permanent deletion with explicit Back / Permanently Delete
 * actions (no typed slug required).
 */
export function UniversityDeleteDialog({
  university,
  onClose,
  onDeleted
}: UniversityDeleteDialogProps) {
  const [step, setStep] = useState<1 | 2>(1);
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

  async function handleConfirmDelete() {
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
            <p className="eyebrow">{`Permanent Delete — Step ${step} of 2`}</p>
            <h2 id="delete-university-title">
              {step === 1
                ? `Delete ${university.nameEn}?`
                : `Confirm permanent deletion of ${university.nameEn}`}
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

        {step === 1 ? (
          <>
            <div className="admin-alert admin-alert-warn">
              <div className="admin-inline-alert-row">
                <AlertTriangle
                  size={18}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  Deleting <strong>{university.nameEn}</strong> (
                  {university.nameTh}) permanently cascades to its collections,
                  products, product galleries, and pickup points. Historical
                  customer order snapshots are never deleted or altered.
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
          </>
        ) : (
          <div className="admin-alert admin-alert-bad">
            <div className="admin-inline-alert-row">
              <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>
                This action cannot be undone. Permanently delete{" "}
                <strong>{university.nameEn}</strong> (
                <code>/shop/{university.slug}</code>), including{" "}
                <strong>{university.collectionCount}</strong> collections,{" "}
                <strong>{university.productCount}</strong> products, and{" "}
                <strong>{university.pickupPointCount}</strong> pickup points?
              </span>
            </div>
          </div>
        )}

        {error ? (
          <div className="admin-alert admin-alert-bad" role="alert">
            <span>{error}</span>
          </div>
        ) : null}

        <div className="admin-modal-actions">
          {step === 1 ? (
            <>
              <button
                type="button"
                className="admin-btn"
                onClick={onClose}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-danger"
                onClick={() => {
                  setError("");
                  setStep(2);
                }}
              >
                Continue to Delete
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="admin-btn"
                onClick={() => {
                  setError("");
                  setStep(1);
                }}
                disabled={deleting}
              >
                Back
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-danger"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>{deleting ? "Deleting…" : "Permanently Delete"}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
