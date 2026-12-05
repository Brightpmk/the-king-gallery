import { BRAND } from "@/lib/domain/brand";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container site-footer-inner">
        <div className="footer-meta">
          <span className="eyebrow">{BRAND.wordmark}</span>
          <span className="caption">{BRAND.taglineEn}</span>
        </div>
        <p className="th-helper flush-bottom">
          ระบบพรีออเดอร์เสื้อเจอร์ซีย์ประจำมหาวิทยาลัย — {BRAND.name}
        </p>
      </div>
    </footer>
  );
}
