import Link from "next/link";
import { BRAND } from "@/lib/domain/brand";
import { displayTitle } from "@/lib/storefront/display";
import { getStoreHome } from "@/lib/server/services/storefront-service";

export async function KgFooter() {
  const { universities } = await getStoreHome();

  return (
    <footer className="kg-footer">
      <p className="kg-footer-mark" aria-label={BRAND.name}>
        {BRAND.wordmark}
      </p>
      <div className="kg-footer-row">
        <nav aria-label="Footer">
          <ul className="kg-footer-links">
            {universities.map((campus) => (
              <li key={campus.slug}>
                <Link href={`/shop/${campus.slug}`}>{displayTitle(campus.nameEn)}</Link>
              </li>
            ))}
            <li>
              <Link href="/tracking">Track order</Link>
            </li>
          </ul>
        </nav>
        <p className="kg-footer-note">Bangkok</p>
      </div>
    </footer>
  );
}
