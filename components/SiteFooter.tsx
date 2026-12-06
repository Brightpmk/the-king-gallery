import Link from "next/link";
import { BRAND } from "@/lib/domain/brand";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span className="site-footer-brand">{BRAND.name}</span>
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
