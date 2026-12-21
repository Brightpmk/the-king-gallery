import type { Metadata } from "next";
import { CheckoutReviewView } from "@/components/checkout/CheckoutReviewView";
import { getLiveStoreCheckoutContext } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Review — ตรวจสอบและยืนยันคำสั่งซื้อ"
};

export default async function CheckoutReviewPage() {
  const { rules } = await getLiveStoreCheckoutContext();
  return <CheckoutReviewView initialRules={rules} />;
}
