"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";
import { StoreImage } from "@/components/StoreImage";
import { QuickAddModal } from "@/components/storefront/QuickAddModal";
import { useReveal } from "@/components/storefront/Reveal";
import {
  getCssAspectRatio,
  type ImageAspectRatio,
  type ImageFitMode,
  type SizeSurchargeMap
} from "@/lib/domain/catalog";
import { formatThb } from "@/lib/format";
import {
  formatEditorialTitle,
  resolveGarmentSwatch
} from "@/lib/storefront/color-swatch";
import type {
  StoreOrderRules,
  StoreProductSummary,
  StoreUniversity
} from "@/lib/storefront/types";

type ProductCardProps = {
  university: StoreUniversity;
  collection: {
    id: string;
    slug: string;
    name: string;
    purchasable: boolean;
    productImageAspectRatio: ImageAspectRatio;
    productImageFit: ImageFitMode;
  };
  product: StoreProductSummary;
  /** Sibling colorways of the same collection, offered inside Quick Add. */
  colorways?: readonly StoreProductSummary[];
  sizeSurcharges: SizeSurchargeMap;
  rules: StoreOrderRules;
  priority?: boolean;
  headingLevel?: "h2" | "h3";
  /** Position in its grid; staggers the first-appearance reveal per row. */
  revealIndex?: number;
};

const REVEAL_COLUMNS = 3;
const REVEAL_STAGGER_MS = 70;

export function ProductCard({
  university,
  collection,
  product,
  colorways,
  sizeSurcharges,
  rules,
  priority = false,
  headingLevel = "h3",
  revealIndex = 0
}: ProductCardProps) {
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const reveal = useReveal<HTMLElement>(
    "rise",
    (revealIndex % REVEAL_COLUMNS) * REVEAL_STAGGER_MS
  );

  const isAutoRatio = collection.productImageAspectRatio === "auto";
  const cssRatio = getCssAspectRatio(collection.productImageAspectRatio);
  const displayName = formatEditorialTitle(product.name);
  const swatch = resolveGarmentSwatch(product.color, product.name, {
    preferName: true
  });
  const productHref = `/products/${encodeURIComponent(product.productId)}`;

  return (
    <>
      <article className="atelier-card" {...reveal}>
        <div
          className="atelier-card-media"
          data-ratio={collection.productImageAspectRatio}
          data-has-image={product.coverImageUrl ? "true" : "false"}
          style={cssRatio ? { aspectRatio: cssRatio } : undefined}
        >
          <Link
            href={productHref}
            className="atelier-card-media-link"
            aria-label={`View ${displayName}`}
          >
            {product.coverImageUrl ? (
              <StoreImage
                src={product.coverImageUrl}
                alt={`${displayName} — ${collection.name}`}
                sizes="(min-width: 1120px) 380px, (min-width: 640px) 46vw, 48vw"
                priority={priority}
                fit={collection.productImageFit}
                autoAspect={isAutoRatio}
                placeholderLabel={displayName}
              />
            ) : (
              <div className="atelier-card-spec-placeholder">
                <span
                  className="swatch-disc is-xl"
                  style={{ backgroundColor: swatch.hex }}
                  data-light={swatch.isLight ? "true" : "false"}
                  aria-hidden="true"
                />
                <span className="atelier-card-spec-title">{displayName}</span>
                <span className="atelier-card-spec-sub">
                  กำลังอัปเดตภาพสินค้า
                </span>
              </div>
            )}
          </Link>

          {!collection.purchasable ? (
            <span className="atelier-card-status" data-status="closed">
              ปิดรับพรีออเดอร์
            </span>
          ) : null}

          {collection.purchasable ? (
            <>
              {/* Mobile (< 640px): compact corner button */}
              <button
                type="button"
                className="atelier-quick-add-mobile"
                aria-label={`Quick Add ${displayName}`}
                aria-haspopup="dialog"
                onClick={() => setQuickAddOpen(true)}
              >
                <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>

              {/* Desktop (>= 640px): hover/focus bar */}
              <button
                type="button"
                className="atelier-quick-add-desktop"
                aria-haspopup="dialog"
                onClick={() => setQuickAddOpen(true)}
              >
                <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                <span>Quick Add</span>
                <span className="sr-only"> {displayName}</span>
              </button>
            </>
          ) : null}
        </div>

        <div className="atelier-card-meta">
          <div className="atelier-card-head">
            {headingLevel === "h2" ? (
              <h2 className="atelier-card-title">
                <Link href={productHref} className="atelier-card-title-link">
                  {displayName}
                </Link>
              </h2>
            ) : (
              <h3 className="atelier-card-title">
                <Link href={productHref} className="atelier-card-title-link">
                  {displayName}
                </Link>
              </h3>
            )}
            <p className="atelier-card-price">
              {formatThb(product.fromPriceThb)}
            </p>
          </div>

          <div className="atelier-card-subrow">
            <span className="atelier-card-swatch-pair">
              <span
                className="swatch-disc"
                style={{ backgroundColor: swatch.hex }}
                data-light={swatch.isLight ? "true" : "false"}
                aria-hidden="true"
              />
              <span>{collection.name}</span>
            </span>
            <span className="atelier-card-sizes-hint">
              {product.availableSizes.length > 1
                ? `${product.availableSizes[0]}–${product.availableSizes[product.availableSizes.length - 1]}`
                : product.availableSizes[0] ?? ""}
            </span>
          </div>
        </div>
      </article>

      {collection.purchasable ? (
        <QuickAddModal
          open={quickAddOpen}
          onClose={() => setQuickAddOpen(false)}
          university={university}
          collection={collection}
          product={product}
          colorways={colorways}
          sizeSurcharges={sizeSurcharges}
          rules={rules}
        />
      ) : null}
    </>
  );
}
