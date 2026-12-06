import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { SalesSummaryManager } from "@/components/admin/sales/SalesSummaryManager";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import { getAdminSalesSummary } from "@/lib/server/services/sales-admin-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Sales Summary"
};

export default async function AdminSalesSummaryPage() {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const initialData = await getAdminSalesSummary({
    paymentScope: "verified_only",
    includeCancelled: false
  });

  return (
    <AdminShell title="Sales Summary">
      <SalesSummaryManager initialData={initialData} />
    </AdminShell>
  );
}
