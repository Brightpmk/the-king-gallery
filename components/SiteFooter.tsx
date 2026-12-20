import Link from "next/link";
import { BRAND } from "@/lib/domain/brand";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";
import type { StoreNavigationData } from "@/lib/storefront/types";

type SiteFooterProps = {
  nav?: StoreNavigationData;
};

export function SiteFooter({ nav }: SiteFooterProps = {}) {
  const universities = nav?.universities ?? [];

  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-top">
          <div className="site-footer-col">
            <Link href="/" className="site-footer-brand">
              {BRAND.wordmark}
            </Link>
            <p className="site-footer-note">
              เสื้อเจอร์ซีย์พรีออเดอร์ประจำมหาวิทยาลัย พร้อมบริการสกรีนชื่อและหมายเลขรายตัว
            </p>
          </div>

          <div className="site-footer-columns">
            {universities.length > 0 ? (
              <div className="site-footer-group">
                <p className="site-footer-group-title">Universities</p>
                <nav
                  className="site-footer-list"
                  aria-label="University catalog links"
                >
                  {universities.map((uni) => (
                    <Link
                      key={uni.id}
                      href={`/shop/${uni.slug}`}
                      className="site-footer-link"
                    >
                      {formatEditorialTitle(uni.nameEn)}
                    </Link>
                  ))}
                </nav>
              </div>
            ) : null}

            <div className="site-footer-group">
              <p className="site-footer-group-title">Client Service</p>
              <nav
                className="site-footer-list"
                aria-label="Customer service links"
              >
                <Link className="site-footer-link" href="/">
                  Shop All
                </Link>
                <Link className="site-footer-link" href="/cart">
                  Shopping Bag
                </Link>
                <Link className="site-footer-link" href="/tracking">
                  ติดตามคำสั่งซื้อ
                </Link>
              </nav>
            </div>
          </div>
        </div>

        <div className="site-footer-bottom">
          <span>{BRAND.name}</span>
          <span>Bangkok, Thailand</span>
        </div>
      </div>
    </footer>
  );
}
