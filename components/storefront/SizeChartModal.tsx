"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { Ruler, X } from "lucide-react";
import { StoreImage } from "@/components/StoreImage";
import {
  EXIT_EASE,
  LUXURY_EASE
} from "@/components/storefront/StorefrontMotion";
import type { SizeSurchargeMap } from "@/lib/domain/catalog";
import {
  formatMeasurementValue,
  getSizeGuideUnitMeta,
  type CollectionSizeGuide
} from "@/lib/domain/size-guide";
import { JERSEY_SIZES } from "@/lib/domain/sizes";
import { formatThb } from "@/lib/format";

type SizeChartModalProps = {
  collectionName: string;
  sizeChartImageUrl: string | null;
  sizeGuide?: CollectionSizeGuide | null;
  sizeSurcharges: SizeSurchargeMap;
  className?: string;
};

export function SizeChartModal({
  collectionName,
  sizeChartImageUrl,
  sizeGuide = null,
  sizeSurcharges,
  className = ""
}: SizeChartModalProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const hasStructuredTable = Boolean(
    sizeGuide && sizeGuide.columns.length > 0 && sizeGuide.rows.length > 0
  );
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

  if (!hasStructuredTable && !sizeChartImageUrl && !hasAnySurcharge) {
    return null;
  }

  function closeModal() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  const isInline = className.includes("is-inline");
  const tableSizes = new Set(sizeGuide?.rows.map((r) => r.size) ?? []);
  const tableHasSurchargeColumn = Boolean(
    hasStructuredTable &&
      sizeGuide?.rows.some((row) => (sizeSurcharges[row.size] ?? 0) > 0)
  );
  const extraSurchargeSizes = hasStructuredTable
    ? JERSEY_SIZES.filter(
        (size) => !tableSizes.has(size) && (sizeSurcharges[size] ?? 0) > 0
      )
    : [];
  const unitMeta = sizeGuide ? getSizeGuideUnitMeta(sizeGuide.unit) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`size-chart-trigger${className ? ` ${className}` : ""}`}
        onClick={() => setOpen(true)}
      >
        {!isInline ? (
          <Ruler size={15} strokeWidth={1.5} aria-hidden="true" />
        ) : null}
        <span>Size Guide</span>
      </button>

      <AnimatePresence>
        {open ? (
          <m.div
            className="store-dialog-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="size-chart-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              transition: { duration: 0.16, ease: EXIT_EASE }
            }}
            transition={{ duration: 0.22, ease: LUXURY_EASE }}
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                closeModal();
              }
            }}
          >
            <m.div
              className="size-chart-dialog"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{
                opacity: 0,
                y: 12,
                transition: { duration: 0.18, ease: EXIT_EASE }
              }}
              transition={{ duration: 0.3, ease: LUXURY_EASE }}
            >
              <header className="size-chart-header">
                <div>
                  <h2 id="size-chart-title">Size Guide</h2>
                  <p className="size-chart-sub">{collectionName}</p>
                </div>
                <button
                  className="size-chart-close"
                  type="button"
                  aria-label="Close size guide"
                  onClick={closeModal}
                >
                  <X size={18} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </header>

              <div className="size-chart-body">
                {hasStructuredTable && sizeGuide && unitMeta ? (
                  <>
                    <div className="size-guide-section">
                      <div className="size-guide-head">
                        <span className="surcharge-heading">
                          Measurements ({unitMeta.labelTh})
                        </span>
                        <span className="size-guide-unit">
                          {unitMeta.labelEn}
                        </span>
                      </div>

                      <div className="size-guide-table-wrap">
                        <table className="size-guide-table">
                          <caption className="sr-only">
                            {`${collectionName} size guide in ${unitMeta.labelEn}`}
                          </caption>
                          <thead>
                            <tr>
                              <th scope="col" className="is-sticky">
                                Size
                              </th>
                              {sizeGuide.columns.map((col) => (
                                <th key={col.id} scope="col">
                                  {col.label}
                                </th>
                              ))}
                              {tableHasSurchargeColumn ? (
                                <th scope="col">Extra</th>
                              ) : null}
                            </tr>
                          </thead>
                          <tbody>
                            {sizeGuide.rows.map((row) => {
                              const fee = sizeSurcharges[row.size] ?? 0;
                              return (
                                <tr key={row.size}>
                                  <th scope="row" className="is-sticky">
                                    {row.size}
                                  </th>
                                  {sizeGuide.columns.map((col) => (
                                    <td key={col.id}>
                                      {formatMeasurementValue(
                                        row.values[col.id] ?? 0
                                      )}
                                    </td>
                                  ))}
                                  {tableHasSurchargeColumn ? (
                                    <td className="size-guide-extra">
                                      {fee > 0 ? `+${formatThb(fee)}` : "—"}
                                    </td>
                                  ) : null}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {sizeGuide.note ? (
                        <p className="size-guide-note">{sizeGuide.note}</p>
                      ) : null}
                    </div>

                    {extraSurchargeSizes.length > 0 ? (
                      <div className="size-chart-surcharges">
                        <p className="surcharge-heading">
                          Additional Size Surcharges (THB)
                        </p>
                        <div className="surcharge-table">
                          {extraSurchargeSizes.map((size) => {
                            const fee = sizeSurcharges[size] ?? 0;
                            return (
                              <div key={size} className="surcharge-chip">
                                <strong>{size}</strong>
                                <span>+{formatThb(fee)}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {sizeChartImageUrl ? (
                      <figure className="size-chart-figure">
                        <StoreImage
                          src={sizeChartImageUrl}
                          alt={`Measurement illustration — ${collectionName}`}
                          sizes="(min-width: 720px) 640px, 92vw"
                          fit="contain"
                          autoAspect
                        />
                        <figcaption className="size-chart-caption">
                          Measurement Reference
                        </figcaption>
                      </figure>
                    ) : null}
                  </>
                ) : (
                  <>
                    {sizeChartImageUrl ? (
                      <figure className="size-chart-figure">
                        <StoreImage
                          src={sizeChartImageUrl}
                          alt={`Size chart — ${collectionName}`}
                          sizes="(min-width: 720px) 640px, 92vw"
                          fit="contain"
                          autoAspect
                        />
                      </figure>
                    ) : (
                      <p className="sf-lede">
                        ยังไม่มีตารางขนาดสำหรับคอลเลกชันนี้
                      </p>
                    )}

                    <div className="size-chart-surcharges">
                      <p className="surcharge-heading">Size Surcharges (THB)</p>
                      <div className="surcharge-table">
                        {JERSEY_SIZES.map((size) => {
                          const fee = sizeSurcharges[size] ?? 0;
                          return (
                            <div key={size} className="surcharge-chip">
                              <strong>{size}</strong>
                              <span>
                                {fee > 0 ? `+${formatThb(fee)}` : "฿0"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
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
            </m.div>
          </m.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
