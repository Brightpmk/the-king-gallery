"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { formatThb } from "@/lib/format";

type OrderDeleteDialogProps = {
  orderId: string;
  customerName: string;
  itemCount: number;
  totalThb: number;
  onClose: () => void;
  onDeleted: (message: string) => Promise<void> | void;
};

/**
 * Two-step button confirmation for permanently deleting an order, its item
 * snapshots, and its private payment slip.
 */
export function OrderDeleteDialog({
  orderId,
  customerName,
  itemCount,
  totalThb,
  onClose,
  onDeleted
}: OrderDeleteDialogProps) {
  const [step, setStep] = useState<1 | 2>(1);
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

  async function handleConfirmDelete() {
    setDeleting(true);
    setError("");
    try {
      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}`,
        { method: "DELETE" }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        slipCleanupStatus?: string;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || "Unable to permanently delete order.");
        return;
      }

      const slipNote =
        payload.slipCleanupStatus === "failed"
          ? " (DB record deleted; private slip cleanup will need manual check)"
          : "";
      await onDeleted(`Permanently deleted order ${orderId}.${slipNote}`);
      onClose();
    } catch {
      setError("Network error while deleting order.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-order-title"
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
            <h2 id="delete-order-title">
              {step === 1
                ? `Delete order ${orderId}?`
                : `Confirm permanent deletion of ${orderId}`}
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
                <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Permanently deleting <strong>{orderId}</strong> ({customerName})
                  removes the order record, all jersey customization snapshots,
                  and attempts to delete its private payment slip. Use{" "}
                  <strong>Cancel Order</strong> instead if you need to preserve
                  order history.
                </span>
              </div>
            </div>

            <div className="admin-delete-counts">
              <div className="admin-delete-count-box">
                <strong>1</strong>
                <span>Order</span>
              </div>
              <div className="admin-delete-count-box">
                <strong>{itemCount}</strong>
                <span>{itemCount === 1 ? "Jersey Item" : "Jersey Items"}</span>
              </div>
              <div className="admin-delete-count-box">
                <strong>{formatThb(totalThb)}</strong>
                <span>Order Total</span>
              </div>
            </div>
          </>
        ) : (
          <div className="admin-alert admin-alert-bad">
            <div className="admin-inline-alert-row">
              <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>
                This action cannot be undone. Permanently delete order{" "}
                <strong>{orderId}</strong> for <strong>{customerName}</strong>{" "}
                ({itemCount} {itemCount === 1 ? "jersey" : "jerseys"},{" "}
                {formatThb(totalThb)}) and remove its private payment slip?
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
