"use client";

import { useState } from "react";
import { KgImage } from "@/components/flagship/KgImage";

type KgGalleryProps = {
  images: string[];
  alt: string;
};

/** Always shows the complete photograph; thumbnails appear for multi-image products. */
export function KgGallery({ images, alt }: KgGalleryProps) {
  const [index, setIndex] = useState(0);
  const current = images[index] ?? null;

  return (
    <div className="kg-gallery" data-multi={images.length > 1}>
      {images.length > 1 ? (
        <ul className="kg-gallery-thumbs" aria-label="Photographs">
          {images.map((src, position) => (
            <li key={`${src}-${position}`}>
              <button
                type="button"
                className="kg-gallery-thumb"
                aria-label={`Photograph ${position + 1} of ${images.length}`}
                aria-current={position === index}
                onClick={() => setIndex(position)}
              >
                <KgImage src={src} alt="" sizes="72px" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="kg-gallery-stage">
        <KgImage
          src={current}
          alt={alt}
          sizes="(min-width: 1100px) 52vw, 100vw"
          priority
        />
      </div>
    </div>
  );
}
