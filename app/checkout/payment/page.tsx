import type { Metadata } from "next";
import { CheckoutPaymentView } from "@/components/checkout/CheckoutPaymentView";
import { getLiveStoreCheckoutContext } from "@/lib/server/services/storefront-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Payment — โอนเงินและอัปโหลดสลิป"
};

export default async function CheckoutPaymentPage() {
  const { rules, payment } = await getLiveStoreCheckoutContext();
  return (
    <CheckoutPaymentView initialRules={rules} initialPayment={payment} />
  );
}
