import type { Metadata } from "next";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { TrackingView } from "@/components/tracking/TrackingView";

export const metadata: Metadata = {
  title: "ติดตามคำสั่งซื้อ"
};

export default function TrackingPage() {
  return (
    <StorefrontShell>
      <div className="content-container">
        <TrackingView />
      </div>
    </StorefrontShell>
  );
}
