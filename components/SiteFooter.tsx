import Link from "next/link";
import { BRAND } from "@/lib/domain/brand";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-col">
          <Link href="/" className="site-footer-brand">
            {BRAND.name}
          </Link>
          <span className="site-footer-note">
            Custom University Pre-Order Jerseys — Bangkok
          </span>
        </div>

        <nav className="site-footer-links" aria-label="Footer navigation">
          <Link className="site-footer-link" href="/">
            Universities
          </Link>
          <Link className="site-footer-link" href="/cart">
            Bag
          </Link>
          <Link className="site-footer-link" href="/tracking">
            ติดตามคำสั่งซื้อ
          </Link>
        </nav>
      </div>
    </footer>
  );
}
