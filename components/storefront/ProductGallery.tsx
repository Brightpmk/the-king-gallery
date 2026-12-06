"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { StoreImage } from "@/components/StoreImage";

type ProductGalleryProps = {
  images: string[];
  productName: string;
  color: string;
};

export function ProductGallery({
  images,
  productName,
  color
}: ProductGalleryProps) {
  const slides = images.length > 0 ? images : [null];
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const triggerRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const altBase = `${productName} (${color})`;

  const scrollToSlide = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(slides.length - 1, target));
      setActiveIndex(clamped);
      const track = trackRef.current;
      if (track && track.clientWidth > 0) {
        track.scrollTo({
          left: clamped * track.clientWidth,
          behavior: "smooth"
        });
      }
    },
    [slides.length]
  );

  function handleTrackScroll() {
    const track = trackRef.current;
    if (!track || track.clientWidth <= 0) {
      return;
    }
    const idx = Math.round(track.scrollLeft / track.clientWidth);
    if (idx !== activeIndex && idx >= 0 && idx < slides.length) {
      setActiveIndex(idx);
    }
  }

  const canZoom = images.length > 0;

  return (
    <section
      className="pdp-gallery-wrap"
      aria-roledescription="carousel"
      aria-label={`รูปภาพสินค้า ${altBase}`}
    >
      <div className="pdp-gallery-stage">
        <div
          ref={trackRef}
          className="pdp-gallery-track"
          tabIndex={0}
          role="group"
          aria-label={`ภาพที่ ${activeIndex + 1} จาก ${slides.length}`}
          onScroll={handleTrackScroll}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              scrollToSlide(activeIndex + 1);
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              scrollToSlide(activeIndex - 1);
            }
          }}
        >
          {slides.map((src, idx) => (
            <button
              key={`${src ?? "placeholder"}-${idx}`}
              ref={(el) => {
                triggerRefs.current[idx] = el;
              }}
              type="button"
              className="pdp-gallery-slide"
              disabled={!canZoom}
              onClick={() => {
                if (canZoom) {
                  setLightboxOpen(true);
                }
              }}
              aria-label={
                canZoom
                  ? `ขยายดูภาพที่ ${idx + 1} จาก ${slides.length} แบบเต็มหน้าจอ`
                  : altBase
              }
            >
              <StoreImage
                src={src}
                alt={`${altBase} — ภาพที่ ${idx + 1}`}
                sizes="(min-width: 960px) 580px, 100vw"
                priority={idx === 0}
                fit="contain"
                placeholderLabel={productName}
              />
            </button>
          ))}
        </div>

        {slides.length > 1 ? (
          <>
            <button
              type="button"
              className="pdp-gallery-arrow pdp-gallery-arrow-prev"
              aria-label="ภาพก่อนหน้า"
              disabled={activeIndex === 0}
              onClick={() => scrollToSlide(activeIndex - 1)}
            >
              <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="pdp-gallery-arrow pdp-gallery-arrow-next"
              aria-label="ภาพถัดไป"
              disabled={activeIndex === slides.length - 1}
              onClick={() => scrollToSlide(activeIndex + 1)}
            >
              <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </>
        ) : null}

        <div className="pdp-gallery-overlay-bar">
          <span className="pdp-gallery-pill" aria-hidden="true">
            {activeIndex + 1} / {slides.length}
          </span>

          {canZoom ? (
            <button
              type="button"
              className="pdp-gallery-pill"
              onClick={() => setLightboxOpen(true)}
              aria-label="เปิดดูภาพขยายเต็มหน้าจอ"
            >
              <Expand size={13} strokeWidth={1.75} aria-hidden="true" />
              <span>ขยายภาพ</span>
            </button>
          ) : null}
        </div>
      </div>

      {images.length > 1 ? (
        <div className="pdp-thumbs" role="tablist" aria-label="เลือกรูปภาพสินค้า">
          {images.map((src, idx) => (
            <button
              key={`thumb-${src}-${idx}`}
              type="button"
              role="tab"
              aria-selected={idx === activeIndex}
              aria-label={`แสดงภาพที่ ${idx + 1}`}
              data-active={idx === activeIndex ? "true" : "false"}
              className="pdp-thumb"
              onClick={() => scrollToSlide(idx)}
            >
              <StoreImage
                src={src}
                alt=""
                sizes="96px"
                fit="cover"
              />
            </button>
          ))}
        </div>
      ) : null}

      {lightboxOpen && canZoom ? (
        <ProductLightbox
          images={images}
          altBase={altBase}
          initialIndex={activeIndex}
          onClose={(finalIndex) => {
            setLightboxOpen(false);
            scrollToSlide(finalIndex);
            triggerRefs.current[finalIndex]?.focus();
          }}
        />
      ) : null}
    </section>
  );
}

function ProductLightbox({
  images,
  altBase,
  initialIndex,
  onClose
}: {
  images: string[];
  altBase: string;
  initialIndex: number;
  onClose: (finalIndex: number) => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const stage = stageRef.current;
    if (stage && stage.clientWidth > 0) {
      stage.scrollLeft = initialIndex * stage.clientWidth;
    }

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [initialIndex]);

  const stepBy = useCallback(
    (delta: number) => {
      setIndex((curr) => {
        const next = Math.max(0, Math.min(images.length - 1, curr + delta));
        const stage = stageRef.current;
        if (stage && stage.clientWidth > 0) {
          stage.scrollTo({
            left: next * stage.clientWidth,
            behavior: "smooth"
          });
        }
        return next;
      });
    },
    [images.length]
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose(index);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        stepBy(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepBy(-1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [index, onClose, stepBy]);

  return (
    <div
      className="store-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`ภาพขยาย ${altBase}`}
    >
      <div className="store-lightbox-bar">
        <span className="caption">
          {altBase} — {index + 1} / {images.length}
        </span>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {images.length > 1 ? (
            <>
              <button
                type="button"
                className="btn-ghost-inline"
                disabled={index === 0}
                onClick={() => stepBy(-1)}
                aria-label="ภาพก่อนหน้า"
              >
                <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn-ghost-inline"
                disabled={index === images.length - 1}
                onClick={() => stepBy(1)}
                aria-label="ภาพถัดไป"
              >
                <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </>
          ) : null}

          <button
            ref={closeButtonRef}
            type="button"
            className="btn-secondary"
            onClick={() => onClose(index)}
            aria-label="ปิดหน้าต่างภาพขยาย"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>ปิด</span>
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className="store-lightbox-stage"
        onScroll={(event) => {
          const el = event.currentTarget;
          if (el.clientWidth > 0) {
            setIndex(Math.round(el.scrollLeft / el.clientWidth));
          }
        }}
      >
        {images.map((src, idx) => (
          <div key={`lb-${src}-${idx}`} className="store-lightbox-slide">
            <StoreImage
              src={src}
              alt={`${altBase} — ภาพขยายที่ ${idx + 1}`}
              sizes="100vw"
              fit="contain"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
