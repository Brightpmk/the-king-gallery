import type { Metadata } from "next";
import { CheckoutDetailsView } from "@/components/checkout/CheckoutDetailsView";
import { getLiveStoreCheckoutContext } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Details — ข้อมูลผู้สั่งซื้อและจัดส่ง"
};

export default async function CheckoutDetailsPage() {
  const { rules } = await getLiveStoreCheckoutContext();
  return <CheckoutDetailsView initialRules={rules} />;
}
