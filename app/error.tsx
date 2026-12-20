"use client";

import Link from "next/link";
import { AlertCircle } from "lucide-react";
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
        <div className="content-container">
          <section className="step-section" aria-labelledby="error-heading">
            <div className="state" role="alert">
              <span className="state-mark" aria-hidden="true">
                <AlertCircle size={20} strokeWidth={1.5} />
              </span>
              <h1 id="error-heading">ไม่สามารถโหลดข้อมูลได้ในขณะนี้</h1>
              <p>
                เกิดข้อผิดพลาดชั่วคราวในการเชื่อมต่อข้อมูลแคตตาล็อก
                กรุณาลองใหม่อีกครั้ง
              </p>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "10px",
                  justifyContent: "center"
                }}
              >
                <button
                  type="button"
                  className="btn btn-primary btn-sm is-thai"
                  onClick={() => reset()}
                >
                  ลองใหม่อีกครั้ง
                </button>
                <Link href="/" className="btn btn-secondary btn-sm is-thai">
                  กลับหน้าหลัก
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
