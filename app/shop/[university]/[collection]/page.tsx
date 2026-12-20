import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  CampusIntro,
  CollectionSection,
  orderCollectionsForShop
} from "@/components/flagship/CampusSections";
import { FlagshipFrame } from "@/components/flagship/FlagshipFrame";
import { KgFooter } from "@/components/flagship/KgFooter";
import { KgHeader } from "@/components/flagship/KgHeader";
import { getFlagshipCampus } from "@/lib/server/services/flagship-service";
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
  const [view, campus, rules] = await Promise.all([
    getStoreCollection(uniSlug, colSlug),
    getFlagshipCampus(uniSlug),
    getStoreOrderRules()
  ]);

  if (!view || !campus) {
    notFound();
  }

  const orderedCollections = orderCollectionsForShop(campus.collections);

  return (
    <FlagshipFrame>
      <KgHeader activeSlug={view.university.slug} />

      <main id="main-content" className="kg-main">
        <CampusIntro
          university={view.university}
          collections={orderedCollections}
          rules={rules}
          current={view}
        />
        <CollectionSection
          view={view}
          rules={rules}
          showTitle={false}
          priorityCount={3}
        />
      </main>

      <KgFooter />
    </FlagshipFrame>
  );
}
