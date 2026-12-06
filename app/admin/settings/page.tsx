import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { PickupPointManager } from "@/components/admin/settings/PickupPointManager";
import { StoreSettingsForm } from "@/components/admin/settings/StoreSettingsForm";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import {
  getAdminStoreSettings,
  listAdminPickupPoints
} from "@/lib/server/services/settings-admin-service";
import { listUniversities } from "@/lib/server/supabase/catalog-repository";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Store Settings"
};

export default async function AdminSettingsPage() {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const [settings, universities, pickupPoints] = await Promise.all([
    getAdminStoreSettings(),
    listUniversities(),
    listAdminPickupPoints()
  ]);

  return (
    <AdminShell title="Settings">
      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">Store Configuration</p>
          <h2 className="display-md">Store Settings &amp; Fulfillment</h2>
          <p className="body-sm flush-bottom">
            Manage global pricing defaults, shipping fees, quantity discounts,
            order quantity limits, merchant payment QR, and university-scoped
            campus pickup points.
          </p>
        </div>
      </div>

      <StoreSettingsForm initialSettings={settings} />

      <PickupPointManager
        universities={universities}
        initialPickupPoints={pickupPoints}
      />
    </AdminShell>
  );
}
