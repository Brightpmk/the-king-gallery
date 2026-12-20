import Link from "next/link";
import { PackageSearch } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { HeaderCartLink } from "@/components/HeaderCartLink";
import { BRAND } from "@/lib/domain/brand";

type SiteHeaderProps = {
  universityLabel?: string;
  universitySlug?: string;
  universityTitle?: string;
  hideCart?: boolean;
};

export function SiteHeader({
  universityLabel,
  universitySlug,
  universityTitle,
  hideCart = false
}: SiteHeaderProps = {}) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <div className="header-left">
          <Link href="/" className="wordmark" aria-label={BRAND.name}>
            <BrandLogo variant="header" priority />
          </Link>
          {universityLabel ? (
            <div className="header-context">
              <span className="header-divider" aria-hidden="true">
                /
              </span>
              {universitySlug ? (
                <Link
                  href={`/shop/${universitySlug}`}
                  className="uni-tag"
                  title={universityTitle ?? universityLabel}
                >
                  {universityLabel}
                </Link>
              ) : (
                <span
                  className="uni-tag"
                  title={universityTitle ?? universityLabel}
                >
                  {universityLabel}
                </span>
              )}
            </div>
          ) : null}
        </div>

        <nav className="header-right" aria-label="Storefront navigation">
          <Link
            href="/tracking"
            className="track-nav-btn"
            aria-label="ติดตามคำสั่งซื้อ"
          >
            <PackageSearch size={16} strokeWidth={1.5} aria-hidden="true" />
            <span className="track-nav-label">Track Order</span>
          </Link>

          {!hideCart ? <HeaderCartLink /> : null}
        </nav>
      </div>
    </header>
  );
}
