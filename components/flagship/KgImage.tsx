"use client";

import Image from "next/image";
import { useState } from "react";

type KgImageProps = {
  src: string | null | undefined;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
};

function canOptimize(src: string): boolean {
  if (src.startsWith("/")) {
    return true;
  }
  try {
    const parsed = new URL(src);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".public.blob.vercel-storage.com")
    );
  } catch {
    return false;
  }
}

/**
 * Fills its positioned parent. Photography is always `contain`ed so no jersey,
 * logo, or size chart is ever cropped; the parent's matte shows around it.
 */
export function KgImage({
  src,
  alt,
  sizes,
  priority = false,
  className
}: KgImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const valid = src && src !== failedSrc ? src : null;

  if (!valid) {
    return (
      <span className="kg-image-empty" role="img" aria-label={alt}>
        No photograph yet
      </span>
    );
  }

  return (
    <Image
      src={valid}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={!canOptimize(valid)}
      data-media-preserve="true"
      className={className ? `kg-image ${className}` : "kg-image"}
      onError={() => setFailedSrc(valid)}
    />
  );
}
