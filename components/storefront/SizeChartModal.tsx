"use client";

import { useEffect, useState } from "react";
import { Ruler, X } from "lucide-react";
import { StoreImage } from "@/components/StoreImage";
import type { SizeSurchargeMap } from "@/lib/domain/catalog";
import { JERSEY_SIZES } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";

type SizeChartModalProps = {
  collectionName: string;
  sizeChartImageUrl: string | null;
  sizeSurcharges: SizeSurchargeMap;
};

export function SizeChartModal({
  collectionName,
  sizeChartImageUrl,
  sizeSurcharges
}: SizeChartModalProps) {
  const [open, setOpen] = useState(false);

  const hasAnySurcharge = JERSEY_SIZES.some(
    (size) => (sizeSurcharges[size] ?? 0) > 0
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!sizeChartImageUrl && !hasAnySurcharge) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        className="btn-ghost-inline"
        onClick={() => setOpen(true)}
      >
        <Ruler size={15} strokeWidth={1.75} aria-hidden="true" />
        <span>ตารางไซส์ &amp; ค่าไซส์พิเศษ</span>
      </button>

      {open ? (
        <div
          className="store-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="size-chart-dialog-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setOpen(false);
            }
          }}
        >
          <div className="store-modal store-modal-wide">
            <div className="store-modal-head">
              <div>
                <p className="eyebrow">Size Guide</p>
                <h2 id="size-chart-dialog-title" className="display-md">
                  ตารางไซส์ — {collectionName}
                </h2>
              </div>
              <button
                type="button"
                className="btn-ghost-inline"
                aria-label="ปิดตารางไซส์"
                onClick={() => setOpen(false)}
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            {sizeChartImageUrl ? (
              <div className="size-chart-frame">
                <StoreImage
                  src={sizeChartImageUrl}
                  alt={`ตารางไซส์ ${collectionName}`}
                  sizes="(min-width: 768px) 680px, 95vw"
                  fit="contain"
                />
              </div>
            ) : (
              <p className="th-helper flush-bottom">
                ยังไม่มีรูปตารางขนาดรอบอกสำหรับคอลเลกชันนี้
              </p>
            )}

            <div className="store-field">
              <span className="store-label">
                อัตราบวกเพิ่มตามไซส์สำหรับคอลเลกชันนี้
              </span>
              <div className="surcharge-table">
                {JERSEY_SIZES.map((size) => {
                  const fee = sizeSurcharges[size] ?? 0;
                  return (
                    <div key={size} className="surcharge-chip">
                      <strong>{size}</strong>
                      <span>{fee > 0 ? `+${formatThb(fee)}` : "ปกติ"}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="store-modal-actions">
              <button
                type="button"
                className="btn-primary th-cta"
                onClick={() => setOpen(false)}
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
