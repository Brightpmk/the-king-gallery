"use client";

import Image from "next/image";
import { useState } from "react";
import { Shirt } from "lucide-react";

type StoreImageProps = {
  src: string | null | undefined;
  alt: string;
  sizes: string;
  priority?: boolean;
  fit?: "cover" | "contain";
  autoAspect?: boolean;
  placeholderLabel?: string;
  className?: string;
};

function canUseNextImageOptimization(src: string): boolean {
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

export function StoreImage({
  src,
  alt,
  sizes,
  priority = false,
  fit = "cover",
  autoAspect = false,
  placeholderLabel,
  className
}: StoreImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const validSrc = src && src !== failedSrc ? src : null;

  if (!validSrc) {
    return (
      <div className="media-placeholder" aria-hidden="true">
        <Shirt size={26} strokeWidth={1.25} />
        {placeholderLabel ? (
          <span className="media-placeholder-label">{placeholderLabel}</span>
        ) : null}
      </div>
    );
  }

  const optimizable = canUseNextImageOptimization(validSrc);

  if (autoAspect) {
    return (
      <Image
        src={validSrc}
        alt={alt}
        width={1200}
        height={900}
        sizes={sizes}
        priority={priority}
        unoptimized={!optimizable}
        data-media-preserve="true"
        data-fit={fit}
        className={
          className
            ? `store-img store-img-auto ${className}`
            : "store-img store-img-auto"
        }
        onError={() => setFailedSrc(validSrc)}
      />
    );
  }

  return (
    <Image
      src={validSrc}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={!optimizable}
      data-media-preserve="true"
      data-fit={fit}
      className={className ? `store-img ${className}` : "store-img"}
      onError={() => setFailedSrc(validSrc)}
    />
  );
}
