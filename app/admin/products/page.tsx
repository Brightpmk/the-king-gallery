import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, FolderKanban, Shirt } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import { listAdminCollectionsForUniversity } from "@/lib/server/services/collection-admin-service";
import { listUniversities } from "@/lib/server/supabase/catalog-repository";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Products"
};

export default async function AdminProductsIndexPage() {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const universities = await listUniversities();
  const grouped = await Promise.all(
    universities.map(async (university) => ({
      university,
      collections: await listAdminCollectionsForUniversity(university.id)
    }))
  );

  const allCollections = grouped.flatMap((entry) => entry.collections);
  if (allCollections.length === 1 && allCollections[0]) {
    redirect(`/admin/collections/${allCollections[0].id}/products`);
  }

  return (
    <AdminShell title="Products">
      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">Catalog Hierarchy — Products</p>
          <h2 className="display-md">Select a Collection</h2>
          <p className="body-sm flush-bottom">
            Choose a collection below to manage its jersey designs, sizes, and
            product galleries directly.
          </p>
        </div>
      </div>

      {allCollections.length === 0 ? (
        <section className="admin-empty-state" aria-label="No collections configured">
          <FolderKanban size={28} strokeWidth={1.5} aria-hidden="true" />
          <h3 className="display-md">Create a collection first</h3>
          <p className="body-sm flush-bottom">
            Products belong to a collection. Create a university and collection
            first, then add products directly from that collection.
          </p>
          <Link href="/admin/universities" className="admin-btn admin-btn-primary">
            Go to Universities
          </Link>
        </section>
      ) : (
        <div className="uni-list">
          {grouped
            .filter((entry) => entry.collections.length > 0)
            .map(({ university, collections }) => (
              <section key={university.id} className="admin-card">
                <div className="uni-title-row">
                  <h3 className="uni-title-en">{university.nameEn}</h3>
                  <span className="caption">{university.nameTh}</span>
                </div>
                <div className="product-jump-grid">
                  {collections.map((collection) => (
                    <Link
                      key={collection.id}
                      href={`/admin/collections/${collection.id}/products`}
                      className="product-jump-card"
                    >
                      <div>
                        <p className="admin-label flush-bottom">
                          {collection.name}
                        </p>
                        <p className="caption flush-bottom">
                          {collection.productCount} products · Default ฿
                          {collection.defaultPriceThb}
                        </p>
                      </div>
                      <span className="admin-nav-item-main">
                        <Shirt size={15} strokeWidth={1.75} aria-hidden="true" />
                        <ArrowRight
                          size={15}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
        </div>
      )}
    </AdminShell>
  );
}
