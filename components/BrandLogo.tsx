import Image from "next/image";
import { BRAND } from "@/lib/domain/brand";

export type BrandLogoVariant = "header" | "footer" | "sidebar" | "login";

type BrandLogoProps = {
  variant?: BrandLogoVariant;
  priority?: boolean;
  className?: string;
};

/**
 * Official The King-Gallery logo lockup.
 * Uses the owner-supplied monochrome mark with original proportions (306x162)
 * and transparent background without resampling or redesign.
 */
export function BrandLogo({
  variant = "header",
  priority = false,
  className
}: BrandLogoProps) {
  const classes = ["brand-logo", `brand-logo-${variant}`, className]
    .filter(Boolean)
    .join(" ");

  return (
    <Image
      src="/brand/king-gallery-logo.png"
      alt={BRAND.name}
      width={306}
      height={162}
      priority={priority}
      unoptimized
      data-media-preserve="true"
      className={classes}
    />
  );
}
