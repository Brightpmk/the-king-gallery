import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { BRAND } from "@/lib/domain/brand";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <Link href="/" className="brand-wordmark" aria-label={BRAND.name}>
          {BRAND.wordmark}
        </Link>

        <div className="site-header-actions">
          <span className="header-badge" aria-label="Pre-order storefront">
            <ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Pre-Order</span>
          </span>
          <ThemeSwitcher />
        </div>
      </div>
    </header>
  );
}
