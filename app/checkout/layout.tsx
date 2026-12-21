import { Suspense, type ReactNode } from "react";
import { CheckoutProvider } from "@/components/checkout/CheckoutProvider";

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <CheckoutProvider>{children}</CheckoutProvider>
    </Suspense>
  );
}
