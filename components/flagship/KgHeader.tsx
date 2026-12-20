import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { KgCartLink } from "@/components/flagship/KgCartLink";
import { KgMenu } from "@/components/flagship/KgMenu";
import { BRAND } from "@/lib/domain/brand";
import { displayTitle } from "@/lib/storefront/display";
import { getStoreHome } from "@/lib/server/services/storefront-service";

/** Campus links stay inline up to this count; beyond it the menu takes over. */
const MAX_INLINE_CAMPUSES = 4;

export async function KgHeader({ activeSlug }: { activeSlug?: string }) {
  const { universities } = await getStoreHome();
  const campuses = universities.map(({ slug, nameEn, nameTh }) => ({
    slug,
    nameEn: displayTitle(nameEn),
    nameTh
  }));
  const inline = campuses.length <= MAX_INLINE_CAMPUSES;

  return (
    <header className="kg-header">
      <div className="kg-header-bar">
        <div className="kg-header-start">
          <KgMenu
            campuses={campuses}
            activeSlug={activeSlug}
            alwaysVisible={!inline}
          />
          {inline ? (
            <nav className="kg-campus-nav" aria-label="Campuses">
              {campuses.map((campus) => (
                <Link
                  key={campus.slug}
                  href={`/shop/${campus.slug}`}
                  aria-current={campus.slug === activeSlug ? "page" : undefined}
                  title={campus.nameTh}
                >
                  {campus.nameEn}
                </Link>
              ))}
            </nav>
          ) : null}
        </div>

        <Link href="/" className="kg-logo" aria-label={`${BRAND.name} home`}>
          <BrandLogo variant="header" priority />
        </Link>

        <div className="kg-header-end">
          <Link href="/tracking" className="kg-track-link">
            Track order
          </Link>
          <KgCartLink />
        </div>
      </div>
    </header>
  );
}
