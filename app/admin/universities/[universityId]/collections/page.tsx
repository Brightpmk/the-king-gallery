import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { CollectionManager } from "@/components/admin/collections/CollectionManager";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import {
  buildNewCollectionDefaults,
  getAuthoritativeStoreSettings
} from "@/lib/server/services/catalog-service";
import { listAdminCollectionsForUniversity } from "@/lib/server/services/collection-admin-service";
import { listUniversities } from "@/lib/server/supabase/catalog-repository";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Collections"
};

type PageProps = {
  params: Promise<{ universityId: string }>;
};

export default async function UniversityCollectionsPage({ params }: PageProps) {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const { universityId } = await params;
  const allUniversities = await listUniversities();
  const university = allUniversities.find((u) => u.id === universityId);
  if (!university) {
    notFound();
  }

  const [collections, settings] = await Promise.all([
    listAdminCollectionsForUniversity(university.id),
    getAuthoritativeStoreSettings()
  ]);
  const defaults = buildNewCollectionDefaults(settings);

  return (
    <AdminShell title="Collections">
      <CollectionManager
        university={university}
        allUniversities={allUniversities}
        initialCollections={collections}
        defaultPriceThb={defaults.defaultPriceThb}
        defaultSizeSurcharges={defaults.sizeSurchargesThb}
      />
    </AdminShell>
  );
}
