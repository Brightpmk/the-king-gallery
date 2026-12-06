"use client";

import { useEffect, useRef, useState } from "react";
import { StoreImage } from "@/components/StoreImage";
import type { SizeSurchargeMap } from "@/lib/domain/catalog";
import { JERSEY_SIZES } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";

type SizeChartModalProps = {
  collectionName: string;
  sizeChartImageUrl: string | null;
  sizeSurcharges: SizeSurchargeMap;
  className?: string;
};

export function SizeChartModal({
  collectionName,
  sizeChartImageUrl,
  sizeSurcharges,
  className = ""
}: SizeChartModalProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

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
        triggerRef.current?.focus();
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

  function closeModal() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`size-chart-trigger${className ? ` ${className}` : ""}`}
        onClick={() => setOpen(true)}
      >
        Size chart
      </button>

      {open ? (
        <div
          className="store-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="size-chart-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <div className="size-chart-dialog">
            <header className="size-chart-header">
              <div>
                <p className="eyebrow">{collectionName}</p>
                <h2 id="size-chart-title">Size chart</h2>
              </div>
              <button
                className="size-chart-close"
                type="button"
                aria-label="Close size chart"
                onClick={closeModal}
              >
                <span aria-hidden="true">&times;</span>
              </button>
            </header>

            <div className="size-chart-body">
              {sizeChartImageUrl ? (
                <figure className="size-chart-figure">
                  <StoreImage
                    src={sizeChartImageUrl}
                    alt={`Size chart — ${collectionName}`}
                    sizes="(min-width: 720px) 680px, 95vw"
                    fit="contain"
                  />
                </figure>
              ) : (
                <p className="body-sm flush-bottom">
                  ยังไม่มีรูปตารางขนาดสำหรับคอลเลกชันนี้
                </p>
              )}

              <div>
                <p className="eyebrow" style={{ marginBottom: "8px" }}>
                  Size surcharges (THB)
                </p>
                <div className="surcharge-table">
                  {JERSEY_SIZES.map((size) => {
                    const fee = sizeSurcharges[size] ?? 0;
                    return (
                      <div key={size} className="surcharge-chip">
                        <strong>{size}</strong>
                        <span>{fee > 0 ? `+${formatThb(fee)}` : "฿0"}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <footer className="size-chart-footer">
              <span>{collectionName}</span>
              <button
                className="btn btn-primary btn-sm"
                type="button"
                onClick={closeModal}
              >
                Done
              </button>
            </footer>
          </div>
        </div>
      ) : null}
    </>
  );
}
