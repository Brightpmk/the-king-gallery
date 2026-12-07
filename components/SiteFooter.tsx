import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { BRAND } from "@/lib/domain/brand";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <Link href="/" className="site-footer-brand" aria-label={BRAND.name}>
        <BrandLogo variant="footer" />
      </Link>
      <span className="site-footer-note">
        University pre-order jerseys ·{" "}
        <span className="serif-italic">Bangkok</span>
      </span>
      <Link className="site-footer-link" href="/tracking">
        ติดตามคำสั่งซื้อ
      </Link>
    </footer>
  );
}
