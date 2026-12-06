"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCheckout } from "@/components/checkout/CheckoutProvider";
import { formatBangkokDateTime } from "@/lib/domain/orders";
import {
  FULFILLMENT_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_NOTES,
  getFulfillmentStatusTone,
  getPaymentStatusTone
} from "@/lib/domain/tracking";
import { formatThb } from "@/lib/format";

export function CheckoutSuccessView() {
  const { confirmedOrder, setConfirmedOrder } = useCheckout();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copyOrderId(orderId: string) {
    try {
      await navigator.clipboard.writeText(orderId);
      setCopied(true);
    } catch {
      // Clipboard may be unavailable; order ID stays selectable on screen.
    }
  }

  if (!confirmedOrder) {
    return (
      <div className="state">
        <span className="state-mark" aria-hidden="true">
          ◇
        </span>
        <h1>ไม่พบข้อมูลคำสั่งซื้อล่าสุดบนหน้านี้</h1>
        <p>
          หากคุณได้ยืนยันคำสั่งซื้อไปแล้ว สามารถตรวจสอบสถานะและรายละเอียดทั้งหมดได้ที่หน้าติดตามคำสั่งซื้อ
        </p>
        <div className="section-head-actions">
          <Link href="/tracking" className="btn btn-primary btn-sm is-thai">
            ติดตามคำสั่งซื้อ
          </Link>
          <Link href="/" className="btn btn-secondary btn-sm is-thai">
            กลับหน้าแรก
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="done">
      <span className="done-mark" aria-hidden="true">
        ✓
      </span>
      <h1 className="display-lg">
        Order <span className="serif-accent">placed</span>
      </h1>
      <p className="lede">
        สั่งซื้อสำเร็จ เราได้รับคำสั่งซื้อและสลิปการโอนเงินของคุณเรียบร้อยแล้ว
      </p>

      <p className="order-id-label">หมายเลขคำสั่งซื้อ</p>
      <div className="order-id" role="status">
        <span className="order-id-value">{confirmedOrder.orderId}</span>
        <button
          className="btn btn-secondary btn-sm is-thai"
          type="button"
          onClick={() => copyOrderId(confirmedOrder.orderId)}
        >
          {copied ? "คัดลอกแล้ว" : "คัดลอก"}
        </button>
      </div>

      <div className="done-next">
        <h2>ข้อมูลและสถานะคำสั่งซื้อ</h2>

        <div className="track-status-row">
          <div className="track-status-block">
            <span className="track-status-label">สถานะการชำระเงิน</span>
            <span
              className={`track-badge is-${getPaymentStatusTone(confirmedOrder.paymentStatus)}`}
            >
              {PAYMENT_STATUS_LABELS[confirmedOrder.paymentStatus]}
            </span>
            <span className="track-status-note">
              {PAYMENT_STATUS_NOTES[confirmedOrder.paymentStatus]}
            </span>
          </div>

          <div className="track-status-block">
            <span className="track-status-label">สถานะคำสั่งซื้อ</span>
            <span
              className={`track-badge is-${getFulfillmentStatusTone(confirmedOrder.fulfillmentStatus)}`}
            >
              {FULFILLMENT_STATUS_LABELS[confirmedOrder.fulfillmentStatus]}
            </span>
          </div>
        </div>

        <p style={{ marginTop: "6px" }}>
          {`${confirmedOrder.universityNameEn} (${confirmedOrder.universityNameTh}) · `}
          {confirmedOrder.deliveryMethod === "pickup"
            ? `รับสินค้าด้วยตนเอง${confirmedOrder.pickupPointLabel ? ` · ${confirmedOrder.pickupPointLabel}` : ""}`
            : "จัดส่งพัสดุ"}
        </p>
        <p className="field-hint">
          {`บันทึกเมื่อ ${formatBangkokDateTime(confirmedOrder.createdAt)} (เวลาประเทศไทย)`}
        </p>
      </div>

      <div className="done-panel">
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">รายการเสื้อและข้อมูลสกรีน</span>
            <span className="panel-title">
              {`${confirmedOrder.itemCount} ตัว`}
            </span>
          </div>
          {confirmedOrder.items.map((item) => (
            <div className="line-item" key={item.itemId}>
              <div className="line-item-text">
                <div className="line-item-name">
                  {`#${item.sequenceNumber} ${item.productName} (${item.color})`}
                </div>
                <div className="line-item-meta">
                  {`${item.collectionName} · ไซส์ ${item.size}`}
                </div>
                <div className="line-item-custom">
                  <span className="line-item-chip">{`ชื่อ: ${item.printedName}`}</span>
                  <span className="line-item-chip">{`เบอร์: ${item.printedNumber}`}</span>
                </div>
              </div>
              <div className="line-item-total">
                {formatThb(item.unitPriceThb)}
              </div>
            </div>
          ))}
        </div>

        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">สรุปยอดชำระ</span>
          </div>
          <dl className="panel-body">
            <div className="kv">
              <dt>ยอดรวมสินค้า</dt>
              <dd>{formatThb(confirmedOrder.merchandiseSubtotalThb)}</dd>
            </div>
            {confirmedOrder.discountThb > 0 ? (
              <div className="kv">
                <dt>ส่วนลดจำนวน</dt>
                <dd className="is-ok">
                  {`-${formatThb(confirmedOrder.discountThb)}`}
                </dd>
              </div>
            ) : null}
            <div className="kv">
              <dt>ค่าจัดส่ง</dt>
              <dd>{formatThb(confirmedOrder.shippingFeeThb)}</dd>
            </div>
            <div className="kv">
              <dt>
                <strong>ยอดที่ชำระทั้งหมด</strong>
              </dt>
              <dd>
                <strong>{formatThb(confirmedOrder.totalThb)}</strong>
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <Link
        className="btn btn-primary btn-block is-thai"
        href="/tracking"
        style={{ marginTop: "var(--s-4)" }}
      >
        ติดตามคำสั่งซื้อ
      </Link>

      <Link
        className="btn btn-secondary btn-block is-thai"
        href="/"
        onClick={() => setConfirmedOrder(null)}
        style={{ marginTop: "var(--s-3)" }}
      >
        สั่งซื้อรายการใหม่
      </Link>
    </div>
  );
}
