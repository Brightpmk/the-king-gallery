"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const triggerRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const altBase = `${productName} — ${color}`;
  const canZoom = images.length > 0;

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
        className="gallery"
        aria-roledescription="carousel"
        aria-label={`Product images for ${altBase}`}
      >
        <div
          className="gallery-track"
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
              key={`${src ?? "placeholder"}-${position}`}
              ref={(el) => {
                triggerRefs.current[position] = el;
              }}
              className="gallery-slide"
              type="button"
              disabled={!canZoom}
              onClick={() => {
                if (canZoom) {
                  setLightboxOpen(true);
                }
              }}
              aria-label={
                canZoom
                  ? `View image ${position + 1} of ${slides.length} full screen`
                  : altBase
              }
            >
              <StoreImage
                src={src}
                alt={`${altBase} — image ${position + 1} of ${slides.length}`}
                sizes="(min-width: 720px) 720px, 100vw"
                priority={position === 0}
                fit="contain"
                placeholderLabel={productName}
              />
            </button>
          ))}
        </div>

        {slides.length > 1 ? (
          <>
            <p className="gallery-counter" aria-hidden="true">
              {index + 1} / {slides.length}
            </p>

            <div className="gallery-dots" role="tablist" aria-label="Choose image">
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

            <div className="gallery-thumbs">
              {images.map((src, position) => (
                <button
                  key={`thumb-${src}-${position}`}
                  type="button"
                  className={`gallery-thumb${position === index ? " is-active" : ""}`}
                  onClick={() => scrollTo(position)}
                  aria-label={`Show image ${position + 1}`}
                >
                  <StoreImage src={src} alt="" sizes="64px" fit="cover" />
                </button>
              ))}
            </div>
          </>
        ) : null}
      </section>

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
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Product image viewer"
    >
      <div className="lightbox-bar">
        <span className="lightbox-counter">
          {index + 1} / {images.length}
        </span>
        <button
          className="lightbox-close"
          ref={closeRef}
          type="button"
          onClick={() => onClose(index)}
          aria-label="Close image viewer"
        >
          ×
        </button>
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
    </div>
  );
}
