import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CollectionShopView } from "@/components/storefront/CollectionShopView";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import {
  getStoreCollection,
  getStoreOrderRules
} from "@/lib/server/services/storefront-service";

type PageProps = {
  params: Promise<{ university: string; collection: string }>;
};

export async function generateMetadata({
  params
}: PageProps): Promise<Metadata> {
  const { university, collection } = await params;
  const view = await getStoreCollection(university, collection);
  if (!view) {
    notFound();
  }
  return {
    title: `${view.collection.name} — ${view.university.nameEn}`,
    description:
      view.collection.description ??
      `คอลเลกชัน ${view.collection.name} ประจำ ${view.university.nameTh}`
  };
}

export default async function CollectionPage({ params }: PageProps) {
  const { university: uniSlug, collection: colSlug } = await params;
  const [view, rules] = await Promise.all([
    getStoreCollection(uniSlug, colSlug),
    getStoreOrderRules()
  ]);

  if (!view) {
    notFound();
  }

  return (
    <StorefrontShell activeUniversitySlug={view.university.slug}>
      <div className="content-container">
        <CollectionShopView view={view} rules={rules} />
      </div>
    </StorefrontShell>
  );
}
