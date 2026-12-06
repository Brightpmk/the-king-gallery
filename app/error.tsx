"use client";

import Link from "next/link";
import { AlertCircle, RotateCcw } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function StorefrontErrorBoundary({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <section className="editorial-section" aria-labelledby="error-heading">
          <div className="container">
            <div className="store-empty-box" role="alert">
              <AlertCircle size={28} strokeWidth={1.5} aria-hidden="true" />
              <p className="eyebrow">Temporary Error</p>
              <h1 id="error-heading" className="display-lg">
                ไม่สามารถโหลดข้อมูลได้ในขณะนี้
              </h1>
              <p className="th-body flush-bottom" style={{ maxWidth: "46ch" }}>
                เกิดข้อผิดพลาดชั่วคราวในการเชื่อมต่อข้อมูลแคตตาล็อก
                กรุณาลองใหม่อีกครั้งหรือกลับไปที่หน้าหลัก
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "center" }}>
                <button
                  type="button"
                  className="btn-primary th-cta"
                  onClick={() => reset()}
                >
                  <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>ลองใหม่อีกครั้ง</span>
                </button>
                <Link href="/" className="btn-secondary th-cta">
                  กลับหน้าหลัก
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
