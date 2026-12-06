import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminDataManager } from "@/components/admin/data/AdminDataManager";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import { getAdminDataPage } from "@/lib/server/services/data-admin-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Data"
};

export default async function AdminDataPage() {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const initialData = await getAdminDataPage({
    table: "orders",
    page: 1,
    pageSize: 50
  });

  return (
    <AdminShell title="Data">
      <AdminDataManager initialData={initialData} />
    </AdminShell>
  );
}
