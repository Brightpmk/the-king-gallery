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
