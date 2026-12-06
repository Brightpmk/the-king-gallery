import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { ProductManager } from "@/components/admin/products/ProductManager";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import {
  getCollectionAdminContextById,
  listAdminCollectionsForUniversity
} from "@/lib/server/services/collection-admin-service";
import { listAdminProductsForCollection } from "@/lib/server/services/product-admin-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Products"
};

type PageProps = {
  params: Promise<{ collectionId: string }>;
};

export default async function CollectionProductsPage({ params }: PageProps) {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const { collectionId } = await params;
  const context = await getCollectionAdminContextById(collectionId).catch(
    () => null
  );
  if (!context) {
    notFound();
  }

  const [products, siblingCollections] = await Promise.all([
    listAdminProductsForCollection(context.collection.id),
    listAdminCollectionsForUniversity(context.university.id)
  ]);

  return (
    <AdminShell title="Products">
      <ProductManager
        university={context.university}
        collection={context.collection}
        siblingCollections={siblingCollections.map((c) => ({
          id: c.id,
          name: c.name
        }))}
        initialProducts={products}
      />
    </AdminShell>
  );
}
