"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { KgImage } from "@/components/flagship/KgImage";

type KgGalleryProps = {
  images: string[];
  alt: string;
};

/**
 * Always displays the complete, uncropped photograph. Multi-image products show
 * vertical/horizontal thumbnails; clicking the stage opens a fullscreen
 * uncropped lightbox in the same monochrome paper grammar.
 */
export function KgGallery({ images, alt }: KgGalleryProps) {
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();

  const safeIndex = images.length > 0 ? Math.min(index, images.length - 1) : 0;
  const current = images[safeIndex] ?? null;
  const multi = images.length > 1;

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }, []);

  const step = useCallback(
    (delta: 1 | -1) => {
      if (images.length < 2) {
        return;
      }
      setIndex((curr) => (curr + delta + images.length) % images.length);
    },
    [images.length]
  );

  useEffect(() => {
    if (!lightboxOpen) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeLightbox();
      } else if (event.key === "ArrowRight") {
        step(1);
      } else if (event.key === "ArrowLeft") {
        step(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxOpen, closeLightbox, step]);

  return (
    <div className="kg-gallery" data-multi={multi}>
      {multi ? (
        <ul className="kg-gallery-thumbs" aria-label="Photographs">
          {images.map((src, position) => (
            <li key={`${src}-${position}`}>
              <button
                type="button"
                className="kg-gallery-thumb"
                aria-label={`Photograph ${position + 1} of ${images.length}`}
                aria-current={position === safeIndex}
                onClick={() => setIndex(position)}
              >
                <KgImage src={src} alt="" sizes="72px" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="kg-gallery-stage">
        {current ? (
          <button
            ref={triggerRef}
            type="button"
            className="kg-gallery-zoom"
            aria-label={`View full photograph: ${alt}`}
            onClick={() => setLightboxOpen(true)}
          >
            <KgImage
              src={current}
              alt={alt}
              sizes="(min-width: 1024px) 52vw, (min-width: 768px) 48vw, 100vw"
              priority
            />
            <span className="kg-gallery-zoom-hint" aria-hidden="true">
              View full
            </span>
          </button>
        ) : (
          <KgImage
            src={null}
            alt={alt}
            sizes="(min-width: 1024px) 52vw, 100vw"
            priority
          />
        )}
      </div>

      {lightboxOpen && current ? (
        <div
          className="kg-dialog-backdrop kg-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeLightbox();
            }
          }}
        >
          <div className="kg-lightbox">
            <header className="kg-lightbox-bar">
              <p id={titleId} className="kg-lightbox-caption">
                {alt}
                {multi ? (
                  <span className="kg-lightbox-count">
                    {safeIndex + 1} / {images.length}
                  </span>
                ) : null}
              </p>
              <div className="kg-lightbox-actions">
                {multi ? (
                  <>
                    <button
                      type="button"
                      className="kg-link"
                      aria-label="Previous photograph"
                      onClick={() => step(-1)}
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      className="kg-link"
                      aria-label="Next photograph"
                      onClick={() => step(1)}
                    >
                      Next
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  className="kg-link"
                  onClick={closeLightbox}
                  autoFocus
                >
                  Close
                </button>
              </div>
            </header>

            <div className="kg-lightbox-stage">
              <KgImage src={current} alt={alt} sizes="96vw" priority />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
