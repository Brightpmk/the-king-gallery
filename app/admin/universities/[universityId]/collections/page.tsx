import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { CollectionManager } from "@/components/admin/collections/CollectionManager";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import {
  buildNewCollectionDefaults,
  getAuthoritativeStoreSettings
} from "@/lib/server/services/catalog-service";
import { listAdminCollectionsByUniversity } from "@/lib/server/supabase/collection-admin-repository";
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
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(universityId)) {
    notFound();
  }

  const [allUniversities, collections, settings] = await Promise.all([
    listUniversities(),
    listAdminCollectionsByUniversity(universityId),
    getAuthoritativeStoreSettings()
  ]);
  const university = allUniversities.find((u) => u.id === universityId);
  if (!university) {
    notFound();
  }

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
