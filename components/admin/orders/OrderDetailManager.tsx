"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import {
  Ban,
  CheckCircle2,
  ExternalLink,
  Save,
  Trash2,
  X
} from "lucide-react";
import { OrderDeleteDialog } from "@/components/admin/orders/OrderDeleteDialog";
import {
  ADMIN_FULFILLMENT_LABELS,
  ADMIN_FULFILLMENT_STATUS_LIST,
  ADMIN_PAYMENT_LABELS,
  ADMIN_PAYMENT_STATUS_LIST,
  getAdminFulfillmentBadgeClass,
  getAdminPaymentBadgeClass,
  getAllowedFulfillmentStatuses,
  type AdminOrderDetail
} from "@/lib/admin/orders";
import {
  formatBangkokDateTime,
  type FulfillmentStatus,
  type PaymentStatus
} from "@/lib/domain/orders";
import { formatThb } from "@/lib/format";

type OrderDetailManagerProps = {
  initialOrder: AdminOrderDetail;
};

export function OrderDetailManager({ initialOrder }: OrderDetailManagerProps) {
  const router = useRouter();
  const [order, setOrder] = useState<AdminOrderDetail>(initialOrder);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(
    initialOrder.paymentStatus
  );
  const [fulfillmentStatus, setFulfillmentStatus] = useState<FulfillmentStatus>(
    initialOrder.fulfillmentStatus
  );
  const [shippingProvider, setShippingProvider] = useState(
    initialOrder.shippingProvider ?? ""
  );
  const [trackingNumber, setTrackingNumber] = useState(
    initialOrder.trackingNumber ?? ""
  );
  const [staffNotes, setStaffNotes] = useState(initialOrder.staffNotes ?? "");
  const [saving, setSaving] = useState(false);
  const [slipLoadError, setSlipLoadError] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "ok" | "bad";
    text: string;
  } | null>(null);

  const allowedFulfillmentStatuses = useMemo(
    () =>
      new Set(
        getAllowedFulfillmentStatuses(paymentStatus, order.deliveryMethod)
      ),
    [paymentStatus, order.deliveryMethod]
  );

  const slipUrl = `/api/admin/orders/${encodeURIComponent(order.orderId)}/slip`;

  function handlePaymentStatusChange(next: PaymentStatus) {
    setPaymentStatus(next);
    const nextAllowed = getAllowedFulfillmentStatuses(
      next,
      order.deliveryMethod
    );
    if (!nextAllowed.includes(fulfillmentStatus)) {
      setFulfillmentStatus("new");
    }
  }

  async function savePatch(
    patch: Record<string, unknown>,
    successMessage: string
  ) {
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.orderId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch)
        }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        order?: AdminOrderDetail;
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.order) {
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to save order changes."
        });
        return;
      }

      const nextOrder = payload.order;
      setOrder(nextOrder);
      setPaymentStatus(nextOrder.paymentStatus);
      setFulfillmentStatus(nextOrder.fulfillmentStatus);
      setShippingProvider(nextOrder.shippingProvider ?? "");
      setTrackingNumber(nextOrder.trackingNumber ?? "");
      setStaffNotes(nextOrder.staffNotes ?? "");
      setConfirmCancel(false);
      setNotice({ tone: "ok", text: successMessage });
    } catch {
      setNotice({ tone: "bad", text: "Network error while saving changes." });
    } finally {
      setSaving(false);
    }
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await savePatch(
      {
        paymentStatus,
        fulfillmentStatus,
        ...(order.deliveryMethod === "shipping"
          ? {
              shippingProvider: shippingProvider.trim() || null,
              trackingNumber: trackingNumber.trim() || null
            }
          : {}),
        staffNotes: staffNotes.trim() || null
      },
      `Saved operational updates for ${order.orderId}.`
    );
  }

  return (
    <>
      <nav className="admin-breadcrumb" aria-label="Breadcrumb">
        <Link href="/admin/orders" className="admin-breadcrumb-link">
          Orders
        </Link>
        <span aria-hidden="true">/</span>
        <span className="admin-breadcrumb-current">{order.orderId}</span>
      </nav>

      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">
            {`${order.universityNameEn} (${order.universityNameTh})`}
          </p>
          <div className="uni-title-row">
            <h2 className="display-md">{order.orderId}</h2>
            <span className={getAdminPaymentBadgeClass(order.paymentStatus)}>
              {`Payment: ${ADMIN_PAYMENT_LABELS[order.paymentStatus]}`}
            </span>
            <span
              className={getAdminFulfillmentBadgeClass(order.fulfillmentStatus)}
            >
              {`Fulfillment: ${ADMIN_FULFILLMENT_LABELS[order.fulfillmentStatus]}`}
            </span>
          </div>
          <p className="body-sm flush-bottom">
            {`Placed ${formatBangkokDateTime(order.createdAt)} · Transfer ${formatBangkokDateTime(order.transferAt)} (Bangkok)`}
          </p>
        </div>

        <div className="admin-head-controls">
          {order.paymentStatus !== "verified" ? (
            <button
              type="button"
              className="admin-btn admin-btn-sm admin-btn-primary"
              disabled={saving}
              onClick={() =>
                void savePatch(
                  { paymentStatus: "verified" },
                  `Marked payment Verified for ${order.orderId}.`
                )
              }
            >
              <CheckCircle2 size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Verify Payment</span>
            </button>
          ) : null}

          {order.fulfillmentStatus !== "cancelled" && !confirmCancel ? (
            <button
              type="button"
              className="admin-btn admin-btn-sm"
              disabled={saving}
              onClick={() => setConfirmCancel(true)}
            >
              <Ban size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Cancel Order</span>
            </button>
          ) : null}

          {confirmCancel ? (
            <>
              <button
                type="button"
                className="admin-btn admin-btn-sm admin-btn-danger"
                disabled={saving}
                onClick={() =>
                  void savePatch(
                    { fulfillmentStatus: "cancelled" },
                    `Cancelled order ${order.orderId}. Historical snapshots preserved.`
                  )
                }
              >
                Confirm Cancel
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-sm admin-btn-ghost"
                disabled={saving}
                onClick={() => setConfirmCancel(false)}
              >
                Keep Order
              </button>
            </>
          ) : null}

          <button
            type="button"
            className="admin-btn admin-btn-sm admin-btn-danger"
            disabled={saving}
            onClick={() => setDeleteDialogOpen(true)}
          >
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Delete Permanently</span>
          </button>
        </div>
      </div>

      {notice ? (
        <div
          className={`admin-alert ${
            notice.tone === "ok" ? "admin-alert-ok" : "admin-alert-bad"
          }`}
          role={notice.tone === "bad" ? "alert" : "status"}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="admin-btn admin-btn-ghost admin-btn-icon"
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            <X size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="admin-detail-grid">
        {/* Left column: Immutable Order Snapshots */}
        <div className="admin-detail-stack">
          <section className="admin-card" aria-label="Jersey items">
            <div className="settings-section-head">
              <div>
                <p className="eyebrow">Immutable Snapshot</p>
                <h3 className="settings-section-title">
                  {`Customized Jerseys (${order.items.length})`}
                </h3>
              </div>
              <span className="caption">1 row per physical jersey</span>
            </div>

            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Collection &amp; Product</th>
                    <th scope="col">Size</th>
                    <th scope="col">Printed Name / Number</th>
                    <th scope="col" className="admin-table-num">
                      Price
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.itemId}>
                      <td>{item.sequenceNumber}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {`${item.productName} (${item.color})`}
                        </div>
                        <div className="caption">
                          {`${item.collectionName} · ${item.productId}`}
                        </div>
                      </td>
                      <td>
                        <span className="admin-badge">{item.size}</span>
                      </td>
                      <td>
                        <div className="uni-actions-row">
                          <span className="admin-mono-pill">
                            {`Name: ${item.printedName}`}
                          </span>
                          <span className="admin-mono-pill">
                            {`No: ${item.printedNumber}`}
                          </span>
                        </div>
                      </td>
                      <td className="admin-table-num">
                        <div style={{ fontWeight: 700 }}>
                          {formatThb(item.lineTotalThb)}
                        </div>
                        {item.sizeSurchargeThb > 0 ? (
                          <div className="caption">
                            {`${formatThb(item.basePriceThb)} + ${formatThb(item.sizeSurchargeThb)}`}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="admin-card" aria-label="Customer and delivery details">
            <div>
              <p className="eyebrow">Immutable Snapshot</p>
              <h3 className="settings-section-title">
                Customer &amp; Delivery Details
              </h3>
            </div>
            <dl className="admin-kv-list">
              <div className="admin-kv-row">
                <dt>Customer Name</dt>
                <dd>{order.fullName}</dd>
              </div>
              <div className="admin-kv-row">
                <dt>Phone</dt>
                <dd>
                  <code>{order.phone}</code>
                </dd>
              </div>
              <div className="admin-kv-row">
                <dt>Instagram</dt>
                <dd>{order.instagram ?? "—"}</dd>
              </div>
              <div className="admin-kv-row">
                <dt>University</dt>
                <dd>{`${order.universityNameEn} (${order.universityNameTh})`}</dd>
              </div>
              <div className="admin-kv-row">
                <dt>Delivery Method</dt>
                <dd>
                  {order.deliveryMethod === "pickup"
                    ? "Campus Pickup (Free)"
                    : "Parcel Shipping"}
                </dd>
              </div>
              {order.deliveryMethod === "shipping" ? (
                <div className="admin-kv-row">
                  <dt>Shipping Address</dt>
                  <dd style={{ whiteSpace: "pre-wrap" }}>
                    {order.shippingAddress ?? "—"}
                  </dd>
                </div>
              ) : (
                <>
                  <div className="admin-kv-row">
                    <dt>Pickup Point</dt>
                    <dd>{order.pickupPointLabel ?? "—"}</dd>
                  </div>
                  <div className="admin-kv-row">
                    <dt>Pickup Location</dt>
                    <dd>{order.pickupPointLocation ?? "—"}</dd>
                  </div>
                </>
              )}
            </dl>
          </section>

          <section className="admin-card" aria-label="Pricing snapshot">
            <div>
              <p className="eyebrow">Immutable Financial Snapshot</p>
              <h3 className="settings-section-title">Pricing Breakdown</h3>
            </div>
            <dl className="admin-kv-list">
              <div className="admin-kv-row">
                <dt>{`Merchandise Subtotal (${order.itemCount} jerseys)`}</dt>
                <dd>{formatThb(order.merchandiseSubtotalThb)}</dd>
              </div>
              <div className="admin-kv-row">
                <dt>
                  {order.quantityDiscountApplied &&
                  order.quantityDiscountMinQtySnapshot
                    ? `Quantity Discount (${order.quantityDiscountMinQtySnapshot}+ items)`
                    : "Quantity Discount"}
                </dt>
                <dd>
                  {order.discountThb > 0
                    ? `-${formatThb(order.discountThb)}`
                    : formatThb(0)}
                </dd>
              </div>
              <div className="admin-kv-row">
                <dt>Net Merchandise</dt>
                <dd>{formatThb(order.netMerchandiseThb)}</dd>
              </div>
              <div className="admin-kv-row">
                <dt>
                  {order.deliveryMethod === "shipping"
                    ? `Shipping Fee (${formatThb(order.shippingFirstRateSnapshotThb)} + ${formatThb(order.shippingAdditionalRateSnapshotThb)}/add)`
                    : "Shipping Fee (Pickup)"}
                </dt>
                <dd>{formatThb(order.shippingFeeThb)}</dd>
              </div>
              <div className="admin-kv-row">
                <dt>
                  <strong>Order Total</strong>
                </dt>
                <dd>
                  <strong>{formatThb(order.totalThb)}</strong>
                </dd>
              </div>
            </dl>
          </section>
        </div>

        {/* Right column: Private Payment Slip + Operational Status Form */}
        <div className="admin-detail-stack">
          <section className="admin-card" aria-label="Private payment slip">
            <div className="settings-section-head">
              <div>
                <p className="eyebrow">Private Storage</p>
                <h3 className="settings-section-title">Payment Evidence</h3>
              </div>
              {order.hasPaymentSlip ? (
                <a
                  href={slipUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="admin-btn admin-btn-sm"
                >
                  <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Open Full</span>
                </a>
              ) : null}
            </div>

            <p className="caption flush-bottom">
              {`Reported transfer time: ${formatBangkokDateTime(order.transferAt)} (Bangkok)`}
            </p>

            {order.hasPaymentSlip && !slipLoadError ? (
              <div className="admin-slip-frame">
                {/* Authenticated private Blob stream; never cached or inverted */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={slipUrl}
                  alt={`Payment slip for ${order.orderId}`}
                  onError={() => setSlipLoadError(true)}
                />
              </div>
            ) : (
              <div className="admin-alert admin-alert-warn" role="status">
                <span>
                  {order.hasPaymentSlip
                    ? "Unable to stream payment slip right now. Verify Vercel Blob OIDC configuration or try opening in a new tab."
                    : "No private payment slip reference recorded for this order."}
                </span>
              </div>
            )}
          </section>

          <form
            className="admin-card"
            onSubmit={handleFormSubmit}
            noValidate
            aria-label="Update order status and shipping"
          >
            <div>
              <p className="eyebrow">Operational Controls</p>
              <h3 className="settings-section-title">
                Status, Tracking &amp; Notes
              </h3>
            </div>

            <div className="admin-field">
              <label htmlFor="detail-payment-status" className="admin-label">
                Payment Status
              </label>
              <select
                id="detail-payment-status"
                className="admin-input admin-select"
                value={paymentStatus}
                onChange={(event) =>
                  handlePaymentStatusChange(event.target.value as PaymentStatus)
                }
              >
                {ADMIN_PAYMENT_STATUS_LIST.map((status) => (
                  <option key={status} value={status}>
                    {ADMIN_PAYMENT_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label
                htmlFor="detail-fulfillment-status"
                className="admin-label"
              >
                Fulfillment Status
              </label>
              <select
                id="detail-fulfillment-status"
                className="admin-input admin-select"
                value={fulfillmentStatus}
                onChange={(event) =>
                  setFulfillmentStatus(event.target.value as FulfillmentStatus)
                }
              >
                {ADMIN_FULFILLMENT_STATUS_LIST.map((status) => {
                  const allowed = allowedFulfillmentStatuses.has(status);
                  return (
                    <option key={status} value={status} disabled={!allowed}>
                      {allowed
                        ? ADMIN_FULFILLMENT_LABELS[status]
                        : `${ADMIN_FULFILLMENT_LABELS[status]} (Unavailable)`}
                    </option>
                  );
                })}
              </select>
              <p className="caption flush-bottom">
                Only Verified orders may enter Production or Fulfillment.
                {order.deliveryMethod === "pickup"
                  ? " Pickup orders use Ready for Pickup (not Shipped)."
                  : " Shipping orders use Shipped (not Ready for Pickup)."}
              </p>
            </div>

            {order.deliveryMethod === "shipping" ? (
              <>
                <div className="admin-field">
                  <label htmlFor="detail-carrier" className="admin-label">
                    Shipping Carrier
                  </label>
                  <input
                    id="detail-carrier"
                    type="text"
                    className="admin-input"
                    maxLength={80}
                    placeholder="e.g. Flash Express, Kerry, Thailand Post"
                    value={shippingProvider}
                    onChange={(event) =>
                      setShippingProvider(event.target.value)
                    }
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="detail-tracking" className="admin-label">
                    Tracking Number
                  </label>
                  <input
                    id="detail-tracking"
                    type="text"
                    className="admin-input"
                    maxLength={120}
                    placeholder="e.g. TH0123456789"
                    value={trackingNumber}
                    onChange={(event) => setTrackingNumber(event.target.value)}
                  />
                </div>
              </>
            ) : null}

            <div className="admin-field">
              <label htmlFor="detail-staff-notes" className="admin-label">
                Internal Staff Notes (never exposed publicly)
              </label>
              <textarea
                id="detail-staff-notes"
                rows={3}
                maxLength={1000}
                className="admin-textarea"
                placeholder="Payment verification notes, reconciliation details, etc."
                value={staffNotes}
                onChange={(event) => setStaffNotes(event.target.value)}
              />
            </div>

            <button
              type="submit"
              className="admin-btn admin-btn-primary"
              disabled={saving}
            >
              <Save size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{saving ? "Saving…" : "Save Changes"}</span>
            </button>
          </form>
        </div>
      </div>

      {deleteDialogOpen ? (
        <OrderDeleteDialog
          orderId={order.orderId}
          customerName={order.fullName}
          itemCount={order.itemCount}
          totalThb={order.totalThb}
          onClose={() => setDeleteDialogOpen(false)}
          onDeleted={() => {
            router.replace("/admin/orders");
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
