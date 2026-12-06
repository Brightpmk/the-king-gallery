import type { FulfillmentStatus, PaymentStatus } from "@/lib/domain/orders";
import type { DeliveryMethod } from "@/lib/domain/pricing";

export const MAX_TRACKING_NAME_LENGTH = 120;
export const MAX_TRACKING_PHONE_LENGTH = 32;
export const DEFAULT_TRACKING_PAGE_SIZE = 10;
export const MAX_TRACKING_PAGE_SIZE = 20;

export type TrackingSearchMode = "phone" | "full_name";

export type StatusBadgeTone = "ok" | "warn" | "info" | "bad";

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "รอตรวจสอบการชำระเงิน",
  verified: "ยืนยันการชำระเงินแล้ว",
  review_required: "อยู่ระหว่างตรวจสอบเพิ่มเติม",
  rejected: "ไม่พบยอดหรือสลิปไม่ผ่าน"
};

export const PAYMENT_STATUS_NOTES: Record<PaymentStatus, string> = {
  pending: "ได้รับสลิปแล้ว ทีมงานจะตรวจสอบด้วยตนเองตามลำดับ",
  verified: "ตรวจสอบยอดโอนเรียบร้อยแล้ว พร้อมเข้าสู่ขั้นตอนผลิต",
  review_required: "ทีมงานกำลังตรวจสอบรายละเอียดสลิปเพิ่มเติม",
  rejected: "สลิปไม่ผ่านการตรวจสอบ กรุณาติดต่อทีมงานพร้อมหมายเลขคำสั่งซื้อ"
};

export const FULFILLMENT_STATUS_LABELS: Record<FulfillmentStatus, string> = {
  new: "รับคำสั่งซื้อแล้ว",
  in_production: "กำลังผลิต",
  ready_for_fulfillment: "พร้อมจัดส่ง",
  shipped: "จัดส่งแล้ว",
  ready_for_pickup: "พร้อมรับสินค้า",
  completed: "เสร็จสิ้น",
  cancelled: "ยกเลิก"
};

export function getPaymentStatusTone(status: PaymentStatus): StatusBadgeTone {
  switch (status) {
    case "verified":
      return "ok";
    case "rejected":
      return "bad";
    case "review_required":
      return "info";
    default:
      return "warn";
  }
}

export function getFulfillmentStatusTone(
  status: FulfillmentStatus
): StatusBadgeTone {
  switch (status) {
    case "completed":
      return "ok";
    case "cancelled":
      return "bad";
    case "in_production":
    case "ready_for_fulfillment":
    case "shipped":
    case "ready_for_pickup":
      return "info";
    default:
      return "warn";
  }
}

export type TrackingTimelineStep = {
  stage: FulfillmentStatus;
  label: string;
  description: string;
  complete: boolean;
  current: boolean;
};

export type TrackingTimeline = {
  cancelled: boolean;
  steps: TrackingTimelineStep[];
};

const SHIPPING_STAGES: ReadonlyArray<{
  stage: FulfillmentStatus;
  label: string;
  description: string;
}> = [
  {
    stage: "new",
    label: "รับคำสั่งซื้อแล้ว",
    description: "บันทึกคำสั่งซื้อเรียบร้อย รอตรวจสอบการชำระเงิน"
  },
  {
    stage: "in_production",
    label: "กำลังผลิต",
    description: "เสื้อและข้อความสกรีนกำลังอยู่ในกระบวนการผลิต"
  },
  {
    stage: "ready_for_fulfillment",
    label: "เตรียมจัดส่ง",
    description: "ผลิตเสร็จแล้ว กำลังแพ็กและเตรียมส่งมอบขนส่ง"
  },
  {
    stage: "shipped",
    label: "จัดส่งแล้ว",
    description: "มอบให้บริษัทขนส่งเรียบร้อยแล้ว"
  },
  {
    stage: "completed",
    label: "เสร็จสิ้น",
    description: "คำสั่งซื้อดำเนินการเสร็จสมบูรณ์"
  }
];

const PICKUP_STAGES: ReadonlyArray<{
  stage: FulfillmentStatus;
  label: string;
  description: string;
}> = [
  {
    stage: "new",
    label: "รับคำสั่งซื้อแล้ว",
    description: "บันทึกคำสั่งซื้อเรียบร้อย รอตรวจสอบการชำระเงิน"
  },
  {
    stage: "in_production",
    label: "กำลังผลิต",
    description: "เสื้อและข้อความสกรีนกำลังอยู่ในกระบวนการผลิต"
  },
  {
    stage: "ready_for_pickup",
    label: "พร้อมรับสินค้า",
    description: "สินค้าพร้อมให้รับตามจุดนัดรับที่เลือกไว้"
  },
  {
    stage: "completed",
    label: "เสร็จสิ้น",
    description: "ลูกค้ารับสินค้าเรียบร้อยแล้ว"
  }
];

export function buildFulfillmentTimeline(
  fulfillmentStatus: FulfillmentStatus,
  deliveryMethod: DeliveryMethod
): TrackingTimeline {
  if (fulfillmentStatus === "cancelled") {
    return { cancelled: true, steps: [] };
  }

  const stages = deliveryMethod === "pickup" ? PICKUP_STAGES : SHIPPING_STAGES;
  const effectiveStage =
    deliveryMethod === "pickup" && fulfillmentStatus === "ready_for_fulfillment"
      ? "ready_for_pickup"
      : fulfillmentStatus;

  const activeIndex = Math.max(
    0,
    stages.findIndex((s) => s.stage === effectiveStage)
  );

  return {
    cancelled: false,
    steps: stages.map((item, idx) => ({
      stage: item.stage,
      label: item.label,
      description: item.description,
      complete: idx <= activeIndex,
      current: idx === activeIndex
    }))
  };
}
