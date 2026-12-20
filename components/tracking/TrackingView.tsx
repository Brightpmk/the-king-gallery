"use client";

import { useId, useRef, useState } from "react";
import { motion } from "motion/react";
import { Search } from "lucide-react";
import { LUXURY_EASE } from "@/components/storefront/StorefrontMotion";
import {
  formatBangkokDateTime,
  type PublicTrackingOrderDto
} from "@/lib/domain/orders";
import {
  DEFAULT_TRACKING_PAGE_SIZE,
  FULFILLMENT_STATUS_LABELS,
  MAX_TRACKING_NAME_LENGTH,
  MAX_TRACKING_PHONE_LENGTH,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_NOTES,
  buildFulfillmentTimeline,
  getFulfillmentStatusTone,
  getPaymentStatusTone,
  type TrackingSearchMode
} from "@/lib/domain/tracking";
import { formatThb } from "@/lib/format";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";

type TrackingApiResponse =
  | {
      ok: true;
      orders: PublicTrackingOrderDto[];
      page: number;
      pageSize: number;
      totalCount: number;
      hasMore: boolean;
    }
  | {
      ok: false;
      code?: string;
      message?: string;
    };

type ViewState =
  | { kind: "idle" }
  | { kind: "loading" }
  | {
      kind: "results";
      orders: PublicTrackingOrderDto[];
      page: number;
      totalCount: number;
      hasMore: boolean;
      loadingMore: boolean;
      loadMoreError: string;
    }
  | { kind: "error"; message: string };

export function TrackingView() {
  const [mode, setMode] = useState<TrackingSearchMode>("phone");
  const [value, setValue] = useState("");
  const [state, setState] = useState<ViewState>({ kind: "idle" });
  const [submittedQuery, setSubmittedQuery] = useState<{
    mode: TrackingSearchMode;
    value: string;
  } | null>(null);

  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isPhone = mode === "phone";

  function switchMode(next: TrackingSearchMode) {
    if (next === mode) return;
    setMode(next);
    setValue("");
    setState({ kind: "idle" });
    setSubmittedQuery(null);
    inputRef.current?.focus();
  }

  async function runSearch() {
    const trimmed = value.trim();
    if (!trimmed || state.kind === "loading") return;

    setState({ kind: "loading" });

    try {
      const response = await fetch("/api/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          value: trimmed,
          page: 1,
          pageSize: DEFAULT_TRACKING_PAGE_SIZE
        }),
        cache: "no-store"
      });
      const result = (await response
        .json()
        .catch(() => ({ ok: false }))) as TrackingApiResponse;

      if (!response.ok || !result.ok) {
        setState({
          kind: "error",
          message:
            (!result.ok && result.message) ||
            "ไม่สามารถตรวจสอบคำสั่งซื้อได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง"
        });
        return;
      }

      setSubmittedQuery({ mode, value: trimmed });
      setState({
        kind: "results",
        orders: result.orders,
        page: result.page,
        totalCount: result.totalCount,
        hasMore: result.hasMore,
        loadingMore: false,
        loadMoreError: ""
      });
    } catch {
      setState({
        kind: "error",
        message: "ไม่สามารถเชื่อมต่อเพื่อตรวจสอบคำสั่งซื้อได้ กรุณาลองใหม่อีกครั้ง"
      });
    }
  }

  async function loadMore() {
    if (state.kind !== "results" || !state.hasMore || state.loadingMore || !submittedQuery) {
      return;
    }

    const nextPage = state.page + 1;
    setState((prev) =>
      prev.kind === "results"
        ? { ...prev, loadingMore: true, loadMoreError: "" }
        : prev
    );

    try {
      const response = await fetch("/api/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: submittedQuery.mode,
          value: submittedQuery.value,
          page: nextPage,
          pageSize: DEFAULT_TRACKING_PAGE_SIZE
        }),
        cache: "no-store"
      });
      const result = (await response
        .json()
        .catch(() => ({ ok: false }))) as TrackingApiResponse;

      if (!response.ok || !result.ok) {
        setState((prev) =>
          prev.kind === "results"
            ? {
                ...prev,
                loadingMore: false,
                loadMoreError:
                  (!result.ok && result.message) ||
                  "ไม่สามารถโหลดรายการเพิ่มเติมได้ กรุณาลองใหม่อีกครั้ง"
              }
            : prev
        );
        return;
      }

      setState((prev) => {
        if (prev.kind !== "results") return prev;
        const existingIds = new Set(prev.orders.map((o) => o.orderId));
        const appended = result.orders.filter(
          (o) => !existingIds.has(o.orderId)
        );
        return {
          kind: "results",
          orders: [...prev.orders, ...appended],
          page: result.page,
          totalCount: result.totalCount,
          hasMore: result.hasMore,
          loadingMore: false,
          loadMoreError: ""
        };
      });
    } catch {
      setState((prev) =>
        prev.kind === "results"
          ? {
              ...prev,
              loadingMore: false,
              loadMoreError:
                "ไม่สามารถเชื่อมต่อเพื่อโหลดรายการเพิ่มเติมได้ กรุณาลองใหม่อีกครั้ง"
            }
          : prev
      );
    }
  }

  return (
    <section
      className="step-section track-section"
      aria-labelledby="tracking-heading"
    >
      <div className="section-head">
        <div className="section-head-text">
          <h1 id="tracking-heading" className="sf-heading">
            Track Order
          </h1>
          <p className="sf-lede">
            กรอกเบอร์โทรศัพท์หรือชื่อ-นามสกุลที่ใช้สั่งซื้อเพื่อตรวจสอบสถานะและรายละเอียดสกรีน
          </p>
        </div>
      </div>

      <form
        className="track-form"
        onSubmit={(event) => {
          event.preventDefault();
          void runSearch();
        }}
      >
        <div className="track-modes" role="radiogroup" aria-label="ค้นหาด้วย">
          <button
            type="button"
            role="radio"
            aria-checked={isPhone}
            className={`track-mode${isPhone ? " is-selected" : ""}`}
            onClick={() => switchMode("phone")}
          >
            <span>เบอร์โทรศัพท์</span>
            {isPhone ? (
              <motion.span
                layoutId="tracking-mode-indicator"
                className="track-mode-indicator"
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
              />
            ) : null}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!isPhone}
            className={`track-mode${!isPhone ? " is-selected" : ""}`}
            onClick={() => switchMode("full_name")}
          >
            <span>ชื่อ-นามสกุล</span>
            {!isPhone ? (
              <motion.span
                layoutId="tracking-mode-indicator"
                className="track-mode-indicator"
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
              />
            ) : null}
          </button>
        </div>

        <div className="field">
          <label className="field-label" htmlFor={inputId}>
            {isPhone ? "ค้นหาด้วยเบอร์โทรศัพท์" : "ค้นหาด้วยชื่อ-นามสกุล"}
          </label>
          <input
            id={inputId}
            ref={inputRef}
            className="field-input"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            type={isPhone ? "tel" : "text"}
            inputMode={isPhone ? "tel" : "text"}
            autoComplete={isPhone ? "tel" : "name"}
            enterKeyHint="search"
            maxLength={
              isPhone ? MAX_TRACKING_PHONE_LENGTH : MAX_TRACKING_NAME_LENGTH
            }
            placeholder={isPhone ? "08xxxxxxxx" : "กรอกชื่อและนามสกุล"}
            autoCapitalize={isPhone ? "none" : "words"}
          />
          <span className="field-hint">
            {isPhone
              ? "ใส่เว้นวรรคหรือขีดกลางได้ ระบบจะจับคู่เบอร์โทรที่ตรงกัน"
              : "กรุณาสะกดชื่อ-นามสกุลให้ตรงกับที่ใช้ตอนสั่งซื้อ"}
          </span>
        </div>

        <button
          className="btn btn-primary btn-block is-thai"
          type="submit"
          disabled={!value.trim() || state.kind === "loading"}
          aria-busy={state.kind === "loading"}
        >
          {state.kind === "loading" ? (
            <>
              <span className="spinner" aria-hidden="true" />
              กำลังค้นหา
            </>
          ) : (
            "ค้นหา"
          )}
        </button>
      </form>

      <div aria-live="polite">
        {state.kind === "error" ? (
          <p className="form-alert track-alert" role="alert">
            {state.message}
          </p>
        ) : null}

        {state.kind === "results" && state.orders.length === 0 ? (
          <div className="state">
            <span className="state-mark" aria-hidden="true">
              <Search size={20} strokeWidth={1.5} />
            </span>
            <h2>ไม่พบคำสั่งซื้อ</h2>
            <p>
              ไม่พบคำสั่งซื้อที่ตรงกับข้อมูลนี้
              กรุณาตรวจสอบการสะกดหรือเบอร์โทรศัพท์แล้วลองใหม่อีกครั้ง
            </p>
          </div>
        ) : null}

        {state.kind === "results" && state.orders.length > 0 ? (
          <>
            <p className="track-count">
              {`พบ ${state.totalCount} คำสั่งซื้อ`}
            </p>
            <div className="track-list">
              {state.orders.map((order) => (
                <TrackedOrderCard key={order.orderId} order={order} />
              ))}
            </div>

            {state.loadMoreError ? (
              <p className="form-alert track-alert" role="alert">
                {state.loadMoreError}
              </p>
            ) : null}

            {state.hasMore ? (
              <div className="track-load-more">
                <button
                  type="button"
                  className="btn btn-secondary btn-block is-thai"
                  disabled={state.loadingMore}
                  onClick={() => void loadMore()}
                >
                  {state.loadingMore ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      กำลังโหลดเพิ่ม…
                    </>
                  ) : (
                    "โหลดคำสั่งซื้อเพิ่มเติม"
                  )}
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}

function TrackedOrderCard({ order }: { order: PublicTrackingOrderDto }) {
  const timeline = buildFulfillmentTimeline(
    order.fulfillmentStatus,
    order.deliveryMethod
  );
  const isShipping = order.deliveryMethod === "shipping";

  return (
    <article className="track-card">
      <header className="track-card-head">
        <div className="track-card-id">
          <span className="track-card-order">{order.orderId}</span>
          <span className="track-card-date">
            {formatBangkokDateTime(order.createdAt)}
          </span>
        </div>
        <span className="track-card-uni">
          {`${formatEditorialTitle(order.universityNameEn)} (${order.universityNameTh})`}
        </span>
      </header>

      <div className="track-status-row">
        <div className="track-status-block">
          <span className="track-status-label">สถานะการชำระเงิน</span>
          <span
            className={`track-badge is-${getPaymentStatusTone(order.paymentStatus)}`}
          >
            {PAYMENT_STATUS_LABELS[order.paymentStatus]}
          </span>
          <span className="track-status-note">
            {PAYMENT_STATUS_NOTES[order.paymentStatus]}
          </span>
        </div>

        <div className="track-status-block">
          <span className="track-status-label">สถานะคำสั่งซื้อ</span>
          <span
            className={`track-badge is-${getFulfillmentStatusTone(order.fulfillmentStatus)}`}
          >
            {FULFILLMENT_STATUS_LABELS[order.fulfillmentStatus]}
          </span>
        </div>
      </div>

      {timeline.cancelled ? (
        <p className="track-cancelled">
          คำสั่งซื้อนี้ถูกยกเลิกแล้ว หากคิดว่าเป็นความผิดพลาด กรุณาติดต่อทีมงาน
        </p>
      ) : (
        <ol className="track-timeline">
          {timeline.steps.map((step) => (
            <li
              key={step.stage}
              className={`track-step${step.complete ? " is-complete" : ""}${
                step.current ? " is-current" : ""
              }`}
              aria-current={step.current ? "step" : undefined}
            >
              <span className="track-step-dot" aria-hidden="true" />
              <span className="track-step-text">
                <span className="track-step-label">{step.label}</span>
                <span className="track-step-desc">{step.description}</span>
              </span>
            </li>
          ))}
        </ol>
      )}

      <div>
        <span className="track-section-label">
          {`รายการเสื้อและข้อมูลสกรีน (${order.itemCount} ตัว)`}
        </span>

        {order.items.length === 0 ? (
          <p className="track-pending-note">ไม่มีรายละเอียดสินค้าในคำสั่งซื้อนี้</p>
        ) : (
          <ul className="track-item-list">
            {order.items.map((item) => (
              <li className="track-item" key={item.itemId}>
                <div className="track-item-main">
                  <span className="track-item-name">
                    {`#${item.sequenceNumber} ${formatEditorialTitle(item.productName)} (${formatEditorialTitle(item.color)})`}
                  </span>
                  <span className="line-item-meta">
                    {`${item.collectionName} — ไซส์ ${item.size}`}
                  </span>
                  <div className="line-item-custom">
                    <span className="line-item-chip">
                      {`ชื่อ: ${item.printedName}`}
                    </span>
                    <span className="line-item-chip">
                      {`เบอร์: ${item.printedNumber}`}
                    </span>
                  </div>
                </div>
                <span className="track-item-meta">
                  {formatThb(item.lineTotalThb)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="track-facts">
        <div className="track-fact">
          <span className="track-fact-label">วิธีรับสินค้า</span>
          <span className="track-fact-value">
            {isShipping
              ? "จัดส่งพัสดุ"
              : order.pickupPointLabel
                ? `รับเอง — ${order.pickupPointLabel}`
                : "รับสินค้าด้วยตนเอง"}
          </span>
        </div>

        <div className="track-fact">
          <span className="track-fact-label">ยอดรวมทั้งหมด</span>
          <span className="track-fact-value">{formatThb(order.totalThb)}</span>
        </div>

        <div className="track-fact">
          <span className="track-fact-label">ยอดสินค้า / ค่าจัดส่ง</span>
          <span className="track-fact-value">
            {order.discountThb > 0
              ? `${formatThb(order.merchandiseSubtotalThb)} - ${formatThb(order.discountThb)} + ${formatThb(order.shippingFeeThb)}`
              : `${formatThb(order.merchandiseSubtotalThb)} + ${formatThb(order.shippingFeeThb)}`}
          </span>
        </div>

        <div className="track-fact">
          <span className="track-fact-label">จำนวนทั้งหมด</span>
          <span className="track-fact-value">{`${order.itemCount} ตัว`}</span>
        </div>
      </div>

      {isShipping ? (
        <div className="track-shipping">
          <span className="track-section-label">ข้อมูลการจัดส่ง</span>
          {order.trackingNumber ? (
            <>
              {order.shippingProvider ? (
                <div className="track-fact">
                  <span className="track-fact-label">บริษัทขนส่ง</span>
                  <span className="track-fact-value">
                    {order.shippingProvider}
                  </span>
                </div>
              ) : null}
              <div className="track-fact">
                <span className="track-fact-label">หมายเลขติดตามพัสดุ</span>
                <span className="track-fact-value track-tracking-number">
                  {order.trackingNumber}
                </span>
              </div>
            </>
          ) : (
            <p className="track-pending-note">
              ยังไม่มีหมายเลขติดตามพัสดุ จะแสดงเมื่อคำสั่งซื้อถูกจัดส่งแล้ว
            </p>
          )}
        </div>
      ) : null}
    </article>
  );
}
