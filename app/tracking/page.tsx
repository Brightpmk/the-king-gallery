import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TrackingView } from "@/components/tracking/TrackingView";

export const metadata: Metadata = {
  title: "ติดตามคำสั่งซื้อ"
};

export default function TrackingPage() {
  return (
    <>
      <SiteHeader />

      <main id="main-content" className="site-main">
        <div className="content-container">
          <TrackingView />
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
