import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { UniversityCatalogView } from "@/components/storefront/UniversityCatalogView";
import { getStoreUniversity } from "@/lib/server/services/storefront-service";

type PageProps = {
  params: Promise<{ university: string }>;
};

export async function generateMetadata({
  params
}: PageProps): Promise<Metadata> {
  const { university: slug } = await params;
  const view = await getStoreUniversity(slug);
  if (!view) {
    notFound();
  }
  return {
    title: `${view.university.nameEn} (${view.university.nameTh})`,
    description: `คอลเลกชันเสื้อเจอร์ซีย์พรีออเดอร์ประจำ ${view.university.nameTh}`
  };
}

export default async function UniversityPage({ params }: PageProps) {
  const { university: slug } = await params;
  const view = await getStoreUniversity(slug);
  if (!view) {
    notFound();
  }

  return (
    <StorefrontShell activeUniversitySlug={view.university.slug}>
      <UniversityCatalogView view={view} />
    </StorefrontShell>
  );
}
