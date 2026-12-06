import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { ProductionManager } from "@/components/admin/production/ProductionManager";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import { listProductionJerseys } from "@/lib/server/services/production-admin-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Production"
};

export default async function AdminProductionPage() {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const initialData = await listProductionJerseys({
    paymentScope: "verified_only",
    fulfillmentStatus: "all_active",
    page: 1,
    pageSize: 50
  });

  return (
    <AdminShell title="Production">
      <ProductionManager initialData={initialData} />
    </AdminShell>
  );
}
