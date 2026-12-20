"use client";

import { useEffect, useId, useRef, useState } from "react";
import { KgImage } from "@/components/flagship/KgImage";
import type { SizeSurchargeMap } from "@/lib/domain/catalog";
import { JERSEY_SIZES } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";

type KgSizeGuideProps = {
  collectionName: string;
  sizeChartImageUrl: string | null;
  sizeSurcharges: SizeSurchargeMap;
};

export function KgSizeGuide({
  collectionName,
  sizeChartImageUrl,
  sizeSurcharges
}: KgSizeGuideProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();

  const surcharged = JERSEY_SIZES.filter(
    (size) => (sizeSurcharges[size] ?? 0) > 0
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    const trigger = triggerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      trigger?.focus();
    };
  }, [open]);

  if (!sizeChartImageUrl && surcharged.length === 0) {
    return null;
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="kg-link"
        onClick={() => setOpen(true)}
      >
        Size guide
      </button>

      {open ? (
        <div
          className="kg-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setOpen(false);
            }
          }}
        >
          <div className="kg-dialog kg-dialog-wide">
            <header className="kg-dialog-head">
              <div>
                <h2 id={titleId} className="kg-dialog-title">
                  Size guide
                </h2>
                <p className="kg-dialog-sub">{collectionName}</p>
              </div>
              <button
                type="button"
                className="kg-link"
                onClick={() => setOpen(false)}
                autoFocus
              >
                Close
              </button>
            </header>

            {sizeChartImageUrl ? (
              <div className="kg-chart">
                <KgImage
                  src={sizeChartImageUrl}
                  alt={`Size chart for ${collectionName}`}
                  sizes="(min-width: 900px) 760px, 94vw"
                />
              </div>
            ) : (
              <p className="kg-dialog-text kg-th">
                ยังไม่มีรูปตารางขนาดสำหรับคอลเลกชันนี้
              </p>
            )}

            {surcharged.length > 0 ? (
              <div className="kg-surcharges">
                <h3 className="kg-dialog-sub">Added to the price</h3>
                <ul>
                  {surcharged.map((size) => (
                    <li key={size}>
                      <span>{size}</span>
                      <span>+{formatThb(sizeSurcharges[size] ?? 0)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
