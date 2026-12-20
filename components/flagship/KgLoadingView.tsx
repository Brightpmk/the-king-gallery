import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { FlagshipFrame } from "@/components/flagship/FlagshipFrame";
import { BRAND } from "@/lib/domain/brand";

type KgLoadingViewProps = {
  label: string;
  variant: "home" | "shop" | "product";
};

/**
 * Synchronous loading shell in the flagship monochrome paper grammar so route
 * transitions never flash the legacy storefront header or footer.
 */
export function KgLoadingView({ label, variant }: KgLoadingViewProps) {
  return (
    <FlagshipFrame>
      <header className="kg-header">
        <div className="kg-header-bar">
          <div className="kg-header-start" aria-hidden="true" />
          <Link href="/" className="kg-logo" aria-label={`${BRAND.name} home`}>
            <BrandLogo variant="header" priority />
          </Link>
          <div className="kg-header-end" aria-hidden="true" />
        </div>
      </header>

      <main id="main-content" className="kg-main kg-loading" aria-busy="true">
        <span className="sr-only">{label}</span>

        {variant === "product" ? (
          <div className="kg-pdp" aria-hidden="true">
            <div className="kg-gallery" data-multi="false">
              <div className="kg-gallery-stage" />
            </div>
            <div className="kg-buy">
              <div className="kg-loading-stack">
                <span className="kg-loading-bar" style={{ width: "36%", height: "14px" }} />
                <span className="kg-loading-bar" style={{ width: "74%", height: "48px" }} />
                <span className="kg-loading-bar" style={{ width: "26%", height: "24px" }} />
                <span className="kg-loading-bar" style={{ width: "100%", height: "108px", marginTop: "16px" }} />
                <span className="kg-loading-bar" style={{ width: "100%", height: "52px" }} />
              </div>
            </div>
          </div>
        ) : (
          <div className="kg-loading-section" aria-hidden="true">
            <div className="kg-loading-stack" style={{ marginBottom: "32px" }}>
              <span className="kg-loading-bar" style={{ width: "min(340px, 68%)", height: "52px" }} />
              <span className="kg-loading-bar" style={{ width: "min(220px, 46%)", height: "16px" }} />
            </div>
            <div className={variant === "home" ? "kg-posters" : "kg-grid"} data-count="3">
              {[0, 1, 2].map((key) => (
                <div key={key} className="kg-card-media" />
              ))}
            </div>
          </div>
        )}
      </main>
    </FlagshipFrame>
  );
}
