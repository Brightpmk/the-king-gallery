import type { ReactNode } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getStoreNavigationData } from "@/lib/server/services/storefront-service";

type StorefrontShellProps = {
  children: ReactNode;
  activeUniversitySlug?: string;
  hideCart?: boolean;
  minimalCheckout?: boolean;
};

/**
 * Shared server shell for customer-facing storefront routes.
 * Loads cached active universities & collections for the global header and
 * mobile navigation drawer without impacting Admin routes.
 */
export async function StorefrontShell({
  children,
  activeUniversitySlug,
  hideCart = false,
  minimalCheckout = false
}: StorefrontShellProps) {
  const nav = await getStoreNavigationData();

  return (
    <>
      <SiteHeader
        nav={nav}
        activeUniversitySlug={activeUniversitySlug}
        hideCart={hideCart}
        minimalCheckout={minimalCheckout}
      />

      <main id="main-content" className="site-main">
        {children}
      </main>

      <SiteFooter nav={nav} />
    </>
  );
}
