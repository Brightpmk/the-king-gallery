import type { Metadata } from "next";
import { CheckoutSuccessView } from "@/components/checkout/CheckoutSuccessView";

export const metadata: Metadata = {
  title: "Order Placed — สั่งซื้อสำเร็จ"
};

export default function CheckoutSuccessPage() {
  return <CheckoutSuccessView />;
}
