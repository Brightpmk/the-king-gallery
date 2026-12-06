import Link from "next/link";
import { PackageSearch } from "lucide-react";
import { HeaderCartLink } from "@/components/HeaderCartLink";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { BRAND } from "@/lib/domain/brand";

type SiteHeaderProps = {
  universityLabel?: string;
  universityTitle?: string;
  hideCart?: boolean;
};

export function SiteHeader({
  universityLabel,
  universityTitle,
  hideCart = false
}: SiteHeaderProps = {}) {
  return (
    <header className="site-header">
      <div className="header-left">
        <Link href="/" className="wordmark" aria-label={BRAND.name}>
          {BRAND.wordmark}
        </Link>
        {universityLabel ? (
          <span className="uni-tag" title={universityTitle ?? universityLabel}>
            <span className="uni-dot" aria-hidden="true" />
            {universityLabel}
          </span>
        ) : null}
      </div>

      <nav className="header-right" aria-label="Storefront navigation">
        <Link
          href="/tracking"
          className="track-nav-btn"
          aria-label="ติดตามคำสั่งซื้อ"
        >
          <PackageSearch size={15} strokeWidth={1.75} aria-hidden="true" />
          <span className="track-nav-label">ติดตามคำสั่งซื้อ</span>
        </Link>

        {!hideCart ? <HeaderCartLink /> : null}

        <ThemeSwitcher />
      </nav>
    </header>
  );
}
