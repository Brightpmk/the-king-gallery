import Link from "next/link";
import { PackageSearch } from "lucide-react";
import { HeaderCartLink } from "@/components/HeaderCartLink";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { BRAND } from "@/lib/domain/brand";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <Link href="/" className="brand-wordmark" aria-label={BRAND.name}>
          {BRAND.wordmark}
        </Link>

        <nav className="site-header-actions" aria-label="เมนูหลักร้านค้า">
          <Link
            href="/tracking"
            className="header-nav-pill"
            aria-label="ติดตามสถานะคำสั่งซื้อ (Track Order)"
          >
            <PackageSearch size={16} strokeWidth={1.75} aria-hidden="true" />
            <span className="header-nav-label">ติดตามออเดอร์</span>
          </Link>

          <HeaderCartLink />

          <ThemeSwitcher />
        </nav>
      </div>
    </header>
  );
}
