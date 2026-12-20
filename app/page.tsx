import { HomeCatalogView } from "@/components/storefront/HomeCatalogView";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { getStoreHomeCatalog } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

type HomePageProps = {
  searchParams: Promise<{ campus?: string }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const [{ campus }, catalog] = await Promise.all([
    searchParams,
    getStoreHomeCatalog()
  ]);

  const initialCampusSlug =
    typeof campus === "string" && campus.trim().length > 0
      ? campus.trim().toLowerCase()
      : undefined;

  return (
    <StorefrontShell activeUniversitySlug={initialCampusSlug}>
      <HomeCatalogView
        catalog={catalog}
        initialCampusSlug={initialCampusSlug}
      />
    </StorefrontShell>
  );
}
