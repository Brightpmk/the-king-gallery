import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { OrderDetailManager } from "@/components/admin/orders/OrderDetailManager";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import { NotFoundError, ValidationError } from "@/lib/server/errors";
import { getAdminOrderDetail } from "@/lib/server/services/order-admin-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type PageProps = {
  params: Promise<{ orderId: string }>;
};

export async function generateMetadata({
  params
}: PageProps): Promise<Metadata> {
  const { orderId } = await params;
  return {
    title: `Order ${decodeURIComponent(orderId)}`
  };
}

export default async function AdminOrderDetailPage({ params }: PageProps) {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const { orderId } = await params;

  let order;
  try {
    order = await getAdminOrderDetail(decodeURIComponent(orderId));
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ValidationError) {
      notFound();
    }
    throw error;
  }

  return (
    <AdminShell title={`Order ${order.orderId}`}>
      <OrderDetailManager initialOrder={order} />
    </AdminShell>
  );
}
