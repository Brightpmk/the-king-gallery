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
import { getStoreOrderRules } from "@/lib/server/services/storefront-service";

type PageProps = {
  params: Promise<{ university: string }>;
};

export async function generateMetadata({
  params
}: PageProps): Promise<Metadata> {
  const { university: slug } = await params;
  const campus = await getFlagshipCampus(slug);
  if (!campus) {
    notFound();
  }
  return {
    title: `${campus.university.nameEn} (${campus.university.nameTh})`,
    description: `คอลเลกชันเสื้อเจอร์ซีย์พรีออเดอร์ประจำ ${campus.university.nameTh}`
  };
}

export default async function UniversityPage({ params }: PageProps) {
  const { university: slug } = await params;
  const [campus, rules] = await Promise.all([
    getFlagshipCampus(slug),
    getStoreOrderRules()
  ]);
  if (!campus) {
    notFound();
  }

  const { university } = campus;
  const collections = orderCollectionsForShop(campus.collections);

  return (
    <FlagshipFrame>
      <KgHeader activeSlug={university.slug} />

      <main id="main-content" className="kg-main">
        <CampusIntro
          university={university}
          collections={collections}
          rules={rules}
        />

        {collections.length === 0 ? (
          <p className="kg-empty kg-th">
            ยังไม่มีคอลเลกชันที่เปิดให้ชม กรุณากลับมาตรวจสอบอีกครั้ง
          </p>
        ) : (
          collections.map((view, index) => (
            <CollectionSection
              key={view.collection.id}
              view={view}
              rules={rules}
              priorityCount={index === 0 ? 3 : 0}
            />
          ))
        )}
      </main>

      <KgFooter />
    </FlagshipFrame>
  );
}
