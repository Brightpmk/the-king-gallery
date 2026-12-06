"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import {
  ADMIN_FULFILLMENT_LABELS,
  ADMIN_FULFILLMENT_STATUS_LIST,
  ADMIN_PAYMENT_LABELS,
  ADMIN_PAYMENT_STATUS_LIST,
  type AdminOrderListItem,
  type BulkOrderSkippedTarget
} from "@/lib/admin/orders";
import {
  canSetFulfillmentStatus,
  isFulfillmentStatusCompatibleWithDelivery,
  type FulfillmentStatus,
  type PaymentStatus
} from "@/lib/domain/orders";

type OrderBulkStatusDialogProps = {
  targets: AdminOrderListItem[];
  onClose: () => void;
  onApplied: (summary: {
    updatedCount: number;
    skipped: BulkOrderSkippedTarget[];
  }) => Promise<void>;
};

export function OrderBulkStatusDialog({
  targets,
  onClose,
  onApplied
}: OrderBulkStatusDialogProps) {
  const [paymentStatus, setPaymentStatus] = useState<"" | PaymentStatus>("");
  const [fulfillmentStatus, setFulfillmentStatus] = useState<
    "" | FulfillmentStatus
  >("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submitting, onClose]);

  const preview = useMemo(() => {
    if (!paymentStatus && !fulfillmentStatus) {
      return { eligible: [] as AdminOrderListItem[], skipped: [] as BulkOrderSkippedTarget[] };
    }

    const eligible: AdminOrderListItem[] = [];
    const skipped: BulkOrderSkippedTarget[] = [];

    for (const order of targets) {
      const nextPayment = paymentStatus || order.paymentStatus;
      const nextFulfillment = fulfillmentStatus || order.fulfillmentStatus;

      if (
        !isFulfillmentStatusCompatibleWithDelivery(
          nextFulfillment,
          order.deliveryMethod
        )
      ) {
        skipped.push({
          orderId: order.orderId,
          reason:
            order.deliveryMethod === "pickup"
              ? "Pickup order cannot be Shipped"
              : "Shipping order cannot be Ready for Pickup"
        });
        continue;
      }

      if (
        !canSetFulfillmentStatus(
          nextPayment,
          nextFulfillment,
          order.deliveryMethod
        )
      ) {
        skipped.push({
          orderId: order.orderId,
          reason: "Requires Verified payment first"
        });
        continue;
      }

      eligible.push(order);
    }

    return { eligible, skipped };
  }, [targets, paymentStatus, fulfillmentStatus]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentStatus && !fulfillmentStatus) {
      setError("Choose at least one status to update.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/admin/orders/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderIds: targets.map((o) => o.orderId),
          ...(paymentStatus ? { paymentStatus } : {}),
          ...(fulfillmentStatus ? { fulfillmentStatus } : {})
        })
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        updatedCount?: number;
        skipped?: BulkOrderSkippedTarget[];
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.message || "Unable to apply bulk status update.");
        return;
      }

      await onApplied({
        updatedCount: payload.updatedCount ?? 0,
        skipped: payload.skipped ?? []
      });
      onClose();
    } catch {
      setError("Network error while updating selected orders.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-order-status-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="admin-modal admin-modal-wide">
        <div className="admin-modal-head">
          <div>
            <p className="eyebrow">Bulk Order Status Update</p>
            <h2 id="bulk-order-status-title">
              {`Update ${targets.length} selected ${targets.length === 1 ? "order" : "orders"}`}
            </h2>
          </div>
          <button
            type="button"
            className="admin-btn admin-btn-ghost admin-btn-icon"
            aria-label="Close dialog"
            onClick={onClose}
            disabled={submitting}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form className="admin-detail-stack" onSubmit={handleSubmit} noValidate>
          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="bulk-payment-status" className="admin-label">
                Payment Status (optional)
              </label>
              <select
                id="bulk-payment-status"
                className="admin-input admin-select"
                value={paymentStatus}
                onChange={(event) => {
                  setPaymentStatus(event.target.value as "" | PaymentStatus);
                  setError("");
                }}
              >
                <option value="">Keep current payment status</option>
                {ADMIN_PAYMENT_STATUS_LIST.map((status) => (
                  <option key={status} value={status}>
                    {ADMIN_PAYMENT_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label htmlFor="bulk-fulfillment-status" className="admin-label">
                Fulfillment Status (optional)
              </label>
              <select
                id="bulk-fulfillment-status"
                className="admin-input admin-select"
                value={fulfillmentStatus}
                onChange={(event) => {
                  setFulfillmentStatus(
                    event.target.value as "" | FulfillmentStatus
                  );
                  setError("");
                }}
              >
                <option value="">Keep current fulfillment status</option>
                {ADMIN_FULFILLMENT_STATUS_LIST.map((status) => (
                  <option key={status} value={status}>
                    {ADMIN_FULFILLMENT_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {paymentStatus || fulfillmentStatus ? (
            <div className="admin-detail-stack" style={{ gap: "10px" }}>
              <p className="body-sm flush-bottom">
                <strong>{preview.eligible.length}</strong> eligible to update ·{" "}
                <strong>{preview.skipped.length}</strong> will be skipped
                (ineligible rows are never silently forced).
              </p>

              {preview.skipped.length > 0 ? (
                <div className="admin-alert admin-alert-warn">
                  <div className="admin-inline-alert-row">
                    <AlertTriangle
                      size={18}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>
                      {preview.skipped
                        .slice(0, 5)
                        .map((item) => `${item.orderId}: ${item.reason}`)
                        .join(" · ")}
                      {preview.skipped.length > 5
                        ? ` (+${preview.skipped.length - 5} more)`
                        : ""}
                    </span>
                  </div>
                </div>
              ) : null}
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
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="admin-btn admin-btn-primary"
              disabled={
                submitting ||
                (!paymentStatus && !fulfillmentStatus) ||
                preview.eligible.length === 0
              }
            >
              <CheckCircle2 size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>
                {submitting
                  ? "Updating…"
                  : `Apply to ${preview.eligible.length} ${preview.eligible.length === 1 ? "Order" : "Orders"}`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
