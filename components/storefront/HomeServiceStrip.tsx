"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Reveal } from "@/components/storefront/Reveal";
import { formatThb } from "@/lib/format";
import type { ShippingRateConfig } from "@/lib/domain/catalog";

type ServiceItem = {
  id: string;
  title: string;
  summary: string;
  detail: ReactNode;
};

export function HomeServiceStrip({
  shippingRates
}: {
  shippingRates: ShippingRateConfig;
}) {
  const [openId, setOpenId] = useState<string | null>(null);

  const items: readonly ServiceItem[] = [
    {
      id: "personalization",
      title: "Personalization Included",
      summary: "รวมสกรีนชื่อ & หมายเลขรายตัว",
      detail: (
        <>
          รวมบริการสกรีนชื่อภาษาอังกฤษ (สูงสุด 15 ตัวอักษร) และหมายเลขตามต้องการ
          ระบุแยกทีละตัวในขั้นตอนสั่งซื้อ
        </>
      )
    },
    {
      id: "delivery",
      title: "Delivery & Campus Pickup",
      summary: `ส่งพัสดุ ${formatThb(shippingRates.firstItemThb)} (+${formatThb(shippingRates.additionalItemThb)}) · รับเองฟรี`,
      detail: (
        <>
          จัดส่งพัสดุตัวแรก {formatThb(shippingRates.firstItemThb)} ตัวถัดไป{" "}
          {formatThb(shippingRates.additionalItemThb)}{" "}
          หรือรับด้วยตนเองที่จุดนัดรับมหาวิทยาลัย ฟรี
        </>
      )
    },
    {
      id: "verification",
      title: "Order Verification & Tracking",
      summary: "QR พร้อมเพย์ · ติดตามสถานะออนไลน์",
      detail: (
        <>
          ชำระผ่าน QR พร้อมเพย์และแนบสลิป ทีมงานตรวจสอบทุกรายการ
          เช็กสถานะได้ตลอดเวลาที่{" "}
          <Link href="/tracking" className="inline-editorial-link">
            Track Order
          </Link>
        </>
      )
    }
  ];

  return (
    <section
      className="atelier-service-strip"
      aria-label="รายละเอียดการสั่งพรีออเดอร์และการจัดส่ง"
    >
      {/* Mobile (< 820px): compact hairline disclosure rows */}
      <div className="atelier-service-mobile">
        {items.map((item) => {
          const isOpen = openId === item.id;
          return (
            <div
              key={item.id}
              className="atelier-service-row"
              data-open={isOpen ? "true" : "false"}
            >
              <button
                type="button"
                className="atelier-service-trigger"
                aria-expanded={isOpen}
                onClick={() =>
                  setOpenId((prev) => (prev === item.id ? null : item.id))
                }
              >
                <span className="atelier-service-trigger-copy">
                  <span className="atelier-service-title">{item.title}</span>
                  <span className="atelier-service-summary">
                    {item.summary}
                  </span>
                </span>
                <ChevronDown
                  size={15}
                  strokeWidth={1.5}
                  className="atelier-service-chevron"
                  aria-hidden="true"
                />
              </button>

              <div
                className="atelier-service-collapse"
                aria-hidden={!isOpen}
              >
                <div className="atelier-service-collapse-inner">
                  <p className="atelier-service-body">{item.detail}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop (>= 820px): quiet 3-column architectural specification strip */}
      <div className="atelier-service-desktop">
        {items.map((item, index) => (
          <Reveal
            key={item.id}
            className="atelier-service-col"
            delay={index * 70}
          >
            <h2 className="atelier-service-title">{item.title}</h2>
            <p className="atelier-service-body">{item.detail}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
