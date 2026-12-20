"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { StoreImage } from "@/components/StoreImage";
import {
  EXIT_EASE,
  LUXURY_EASE
} from "@/components/storefront/StorefrontMotion";
import {
  formatEditorialTitle,
  resolveGarmentSwatch
} from "@/lib/storefront/color-swatch";

type ProductGalleryProps = {
  images: string[];
  productName: string;
  color: string;
  transitionKey: string;
};

export function ProductGallery({
  images,
  productName,
  color,
  transitionKey
}: ProductGalleryProps) {
  const slides = images.length > 0 ? images : [null];
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const triggerRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const displayName = formatEditorialTitle(productName);
  const altBase = `${displayName} — ${formatEditorialTitle(color)}`;
  const canZoom = images.length > 0;
  const swatch = resolveGarmentSwatch(color, productName, { preferName: true });

  const scrollTo = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(slides.length - 1, next));
      setIndex(clamped);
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

  const onScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track || track.clientWidth <= 0) {
      return;
    }
    const next = Math.round(track.scrollLeft / track.clientWidth);
    setIndex((current) => (current === next ? current : next));
  }, []);

  return (
    <>
      <section
        className="pdp-gallery"
        aria-roledescription="carousel"
        aria-label={`Product images for ${altBase}`}
      >
        <AnimatePresence mode="wait">
          <m.div
            key={transitionKey}
            initial={{ opacity: 0.35, scale: 1.016 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{
              opacity: 0.25,
              transition: { duration: 0.14, ease: EXIT_EASE }
            }}
            transition={{ duration: 0.32, ease: LUXURY_EASE }}
          >
            {/* Desktop editorial stack (uncropped contain frames) */}
            <div className="pdp-gallery-stack">
              {slides.map((src, position) => (
                <button
                  key={`desk-${src ?? "placeholder"}-${position}`}
                  ref={(el) => {
                    triggerRefs.current[position] = el;
                  }}
                  type="button"
                  disabled={!canZoom}
                  className="pdp-gallery-frame"
                  data-has-image={src ? "true" : "false"}
                  onClick={() => {
                    if (canZoom) {
                      setIndex(position);
                      setLightboxOpen(true);
                    }
                  }}
                  aria-label={
                    canZoom
                      ? `Zoom image ${position + 1} of ${slides.length} for ${displayName}`
                      : altBase
                  }
                >
                  {src ? (
                    <>
                      <StoreImage
                        src={src}
                        alt={`${altBase} — image ${position + 1} of ${slides.length}`}
                        sizes="(min-width: 960px) 760px, 100vw"
                        priority={position === 0}
                        fit="contain"
                      />
                      <span className="pdp-zoom-pill" aria-hidden="true">
                        <Maximize2 size={13} strokeWidth={1.5} />
                        <span>Zoom</span>
                      </span>
                    </>
                  ) : (
                    <div className="atelier-card-spec-placeholder is-pdp">
                      <span
                        className="swatch-disc is-2xl"
                        style={{ backgroundColor: swatch.hex }}
                        data-light={swatch.isLight ? "true" : "false"}
                        aria-hidden="true"
                      />
                      <span className="atelier-card-spec-title">
                        {displayName}
                      </span>
                      <span className="atelier-card-spec-sub">
                        กำลังอัปเดตภาพสินค้าสำหรับมหาวิทยาลัยนี้
                      </span>
                    </div>
                  )}
                </button>
              ))}
            </div>

            {/* Mobile horizontal swipe carousel */}
            <div className="pdp-gallery-mobile">
              <div className="pdp-mobile-stage">
                <div
                  className="pdp-mobile-track"
                  ref={trackRef}
                  onScroll={onScroll}
                  tabIndex={0}
                  role="group"
                  aria-label={`Image ${index + 1} of ${slides.length}`}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowRight") {
                      event.preventDefault();
                      scrollTo(index + 1);
                    } else if (event.key === "ArrowLeft") {
                      event.preventDefault();
                      scrollTo(index - 1);
                    }
                  }}
                >
                  {slides.map((src, position) => (
                    <button
                      key={`mob-${src ?? "placeholder"}-${position}`}
                      type="button"
                      disabled={!canZoom}
                      className="pdp-mobile-slide"
                      onClick={() => {
                        if (canZoom) {
                          setIndex(position);
                          setLightboxOpen(true);
                        }
                      }}
                      aria-label={
                        canZoom
                          ? `View image ${position + 1} full screen`
                          : altBase
                      }
                    >
                      {src ? (
                        <StoreImage
                          src={src}
                          alt={`${altBase} — image ${position + 1} of ${slides.length}`}
                          sizes="100vw"
                          priority={position === 0}
                          fit="contain"
                        />
                      ) : (
                        <div className="atelier-card-spec-placeholder is-pdp">
                          <span
                            className="swatch-disc is-2xl"
                            style={{ backgroundColor: swatch.hex }}
                            data-light={swatch.isLight ? "true" : "false"}
                            aria-hidden="true"
                          />
                          <span className="atelier-card-spec-title">
                            {displayName}
                          </span>
                          <span className="atelier-card-spec-sub">
                            กำลังอัปเดตภาพสินค้า
                          </span>
                        </div>
                      )}
                    </button>
                  ))}
                </div>

                {canZoom ? (
                  <span className="pdp-zoom-pill" aria-hidden="true">
                    <Maximize2 size={13} strokeWidth={1.5} />
                  </span>
                ) : null}
              </div>

              {slides.length > 1 ? (
                <div className="gallery-footer">
                  <p className="gallery-counter" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")} /{" "}
                    {String(slides.length).padStart(2, "0")}
                  </p>
                  <div
                    className="gallery-dots"
                    role="tablist"
                    aria-label="Choose image"
                  >
                    {slides.map((src, position) => (
                      <button
                        key={`dot-${src ?? "placeholder"}-${position}`}
                        type="button"
                        role="tab"
                        aria-selected={position === index}
                        aria-label={`Show image ${position + 1}`}
                        className={`gallery-dot${position === index ? " is-active" : ""}`}
                        onClick={() => scrollTo(position)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </m.div>
        </AnimatePresence>
      </section>

      <AnimatePresence>
        {lightboxOpen && canZoom ? (
          <GalleryLightbox
            images={images}
            alt={altBase}
            startIndex={index}
            onClose={(finalIndex) => {
              setLightboxOpen(false);
              scrollTo(finalIndex);
              triggerRefs.current[finalIndex]?.focus();
            }}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}

function GalleryLightbox({
  images,
  alt,
  startIndex,
  onClose
}: {
  images: string[];
  alt: string;
  startIndex: number;
  onClose: (finalIndex: number) => void;
}) {
  const [index, setIndex] = useState(startIndex);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const track = trackRef.current;
    if (track && track.clientWidth > 0) {
      track.scrollLeft = startIndex * track.clientWidth;
    }

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [startIndex]);

  const move = useCallback(
    (delta: number) => {
      setIndex((current) => {
        const next = Math.max(0, Math.min(images.length - 1, current + delta));
        const track = trackRef.current;
        if (track && track.clientWidth > 0) {
          track.scrollTo({
            left: next * track.clientWidth,
            behavior: "smooth"
          });
        }
        return next;
      });
    },
    [images.length]
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose(index);
      } else if (event.key === "ArrowRight") {
        move(1);
      } else if (event.key === "ArrowLeft") {
        move(-1);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [index, move, onClose]);

  return (
    <m.div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Product image viewer"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{
        opacity: 0,
        transition: { duration: 0.18, ease: EXIT_EASE }
      }}
      transition={{ duration: 0.24, ease: LUXURY_EASE }}
    >
      <div className="lightbox-bar">
        <span className="lightbox-counter">
          {String(index + 1).padStart(2, "0")} /{" "}
          {String(images.length).padStart(2, "0")}
        </span>
        <div className="lightbox-controls">
          {images.length > 1 ? (
            <>
              <button
                className="lightbox-close"
                type="button"
                disabled={index === 0}
                onClick={() => move(-1)}
                aria-label="Previous image"
              >
                <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <button
                className="lightbox-close"
                type="button"
                disabled={index >= images.length - 1}
                onClick={() => move(1)}
                aria-label="Next image"
              >
                <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </>
          ) : null}
          <button
            className="lightbox-close"
            ref={closeRef}
            type="button"
            onClick={() => onClose(index)}
            aria-label="Close image viewer"
          >
            <X size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="lightbox-track"
        ref={trackRef}
        onScroll={(event) => {
          const track = event.currentTarget;
          if (track.clientWidth > 0) {
            setIndex(Math.round(track.scrollLeft / track.clientWidth));
          }
        }}
      >
        {images.map((src, position) => (
          <div className="lightbox-slide" key={`light-${src}-${position}`}>
            <StoreImage
              src={src}
              alt={`${alt} — image ${position + 1} of ${images.length}`}
              sizes="100vw"
              fit="contain"
            />
          </div>
        ))}
      </div>
    </m.div>
  );
}
