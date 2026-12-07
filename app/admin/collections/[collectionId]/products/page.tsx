import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { ProductManager } from "@/components/admin/products/ProductManager";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import { getAdminCollectionProductsContext } from "@/lib/server/supabase/collection-admin-repository";
import { listAdminProductsByCollection } from "@/lib/server/supabase/product-admin-repository";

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
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(collectionId)) {
    notFound();
  }

  const [context, products] = await Promise.all([
    getAdminCollectionProductsContext(collectionId).catch(() => null),
    listAdminProductsByCollection(collectionId).catch(() => [])
  ]);
  if (!context) {
    notFound();
  }

  return (
    <AdminShell title="Products">
      <ProductManager
        university={context.university}
        collection={context.collection}
        siblingCollections={context.siblingCollections}
        initialProducts={products}
      />
    </AdminShell>
  );
}
