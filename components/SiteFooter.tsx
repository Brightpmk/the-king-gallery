import Link from "next/link";
import { BRAND } from "@/lib/domain/brand";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container site-footer-inner">
        <div className="footer-top">
          <div className="footer-brand-block">
            <Link href="/" className="footer-wordmark">
              {BRAND.wordmark}
            </Link>
            <p className="th-helper flush-bottom">
              {BRAND.taglineTh}
            </p>
          </div>

          <nav className="footer-links" aria-label="ลิงก์ส่วนท้าย">
            <Link href="/" className="footer-link">
              เลือกมหาวิทยาลัย
            </Link>
            <Link href="/cart" className="footer-link">
              ตะกร้าสินค้า
            </Link>
            <Link href="/tracking" className="footer-link">
              ติดตามคำสั่งซื้อ
            </Link>
          </nav>
        </div>

        <div className="footer-meta">
          <span className="caption">{BRAND.taglineEn}</span>
          <span className="caption">Pre-Order Atelier — Made to Order</span>
        </div>
      </div>
    </footer>
  );
}
