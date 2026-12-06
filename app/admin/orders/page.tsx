import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { OrderListManager } from "@/components/admin/orders/OrderListManager";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import { listAdminOrdersWithFilters } from "@/lib/server/services/order-admin-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Orders"
};

export default async function AdminOrdersPage() {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const initialData = await listAdminOrdersWithFilters({
    page: 1,
    pageSize: 20,
    sort: "created_desc"
  });

  return (
    <AdminShell title="Orders">
      <OrderListManager initialData={initialData} />
    </AdminShell>
  );
}
