import type { Metadata } from "next";
import { JerseyCustomizationView } from "@/components/checkout/JerseyCustomizationView";
import { getStoreOrderRules } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Personalize — สกรีนชื่อและหมายเลข"
};

export default async function JerseyCustomizationPage() {
  const rules = await getStoreOrderRules();
  return <JerseyCustomizationView initialRules={rules} />;
}
