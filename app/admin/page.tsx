import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  ClipboardList,
  Database,
  Factory,
  Settings
} from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  ADMIN_FULFILLMENT_LABELS,
  ADMIN_PAYMENT_LABELS,
  getAdminFulfillmentBadgeClass,
  getAdminPaymentBadgeClass
} from "@/lib/admin/orders";
import { formatBangkokDateTime } from "@/lib/domain/orders";
import { formatThb } from "@/lib/format";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import { listAdminOrdersPage } from "@/lib/server/supabase/order-admin-repository";
import { getAdminSalesSummary } from "@/lib/server/services/sales-admin-service";
import { listAdminUniversities } from "@/lib/server/services/university-admin-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Dashboard"
};

export default async function AdminDashboardPage() {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const [universities, salesSummary, recentOrdersPage] = await Promise.all([
    listAdminUniversities(),
    getAdminSalesSummary({
      paymentScope: "verified_only",
      includeCancelled: false
    }),
    listAdminOrdersPage({ page: 1, pageSize: 8, sort: "created_desc" })
  ]);

  const activeUniversityCount = universities.filter((u) => u.active).length;
  const totalCollections = universities.reduce(
    (sum, u) => sum + u.collectionCount,
    0
  );
  const totalProducts = universities.reduce(
    (sum, u) => sum + u.productCount,
    0
  );

  return (
    <AdminShell title="Dashboard">
      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">Operations &amp; Catalog Overview</p>
          <h2 className="display-md">Storefront Dashboard</h2>
          <p className="body-sm flush-bottom">
            Verified revenue metrics exclude cancelled and unverified orders.
            Review pending slips, monitor production jerseys, and export
            reports.
          </p>
        </div>

        <div className="uni-actions-row">
          <Link href="/admin/orders" className="admin-btn admin-btn-primary">
            <ClipboardList size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Orders</span>
            <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <Link href="/admin/production" className="admin-btn">
            <Factory size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Production</span>
          </Link>
          <Link href="/admin/sales" className="admin-btn">
            <BarChart3 size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Sales</span>
          </Link>
          <Link href="/admin/data" className="admin-btn">
            <Database size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Data</span>
          </Link>
          <Link href="/admin/settings" className="admin-btn">
            <Settings size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Settings</span>
          </Link>
        </div>
      </div>

      {/* Order & Revenue Metrics */}
      <section className="admin-stats-grid-4" aria-label="Order and revenue metrics">
        <article className="admin-card">
          <p className="eyebrow">Verified Net Merchandise</p>
          <p className="admin-stat-value">
            {formatThb(salesSummary.statusOverview.verifiedNetMerchandiseThb)}
          </p>
          <p className="caption flush-bottom">
            Verified, non-cancelled merchandise minus order discounts.
          </p>
        </article>

        <article className="admin-card">
          <p className="eyebrow">Verified Grand Total</p>
          <p className="admin-stat-value">
            {formatThb(salesSummary.statusOverview.verifiedGrandTotalThb)}
          </p>
          <p className="caption flush-bottom">
            {`${salesSummary.statusOverview.verifiedActiveOrders} verified orders · includes ${formatThb(salesSummary.totals.shippingFeeThb)} shipping.`}
          </p>
        </article>

        <article className="admin-card">
          <p className="eyebrow">Pending Verification</p>
          <p className="admin-stat-value">
            {salesSummary.statusOverview.pendingReviewOrders.toLocaleString()}
          </p>
          <p className="caption flush-bottom">
            {`${formatThb(salesSummary.statusOverview.pendingReviewTotalThb)} awaiting payment slip review.`}
          </p>
        </article>

        <article className="admin-card">
          <p className="eyebrow">Verified Jerseys</p>
          <p className="admin-stat-value">
            {salesSummary.statusOverview.verifiedActiveJerseys.toLocaleString()}
          </p>
          <p className="caption flush-bottom">
            {`${salesSummary.statusOverview.cancelledOrders} cancelled · ${salesSummary.statusOverview.rejectedOrders} rejected excluded.`}
          </p>
        </article>
      </section>

      {/* Recent Orders */}
      <section className="admin-card" aria-label="Recent orders">
        <div className="settings-section-head">
          <div>
            <p className="eyebrow">Latest Activity</p>
            <h3 className="settings-section-title">Recent Orders</h3>
          </div>
          <Link href="/admin/orders" className="admin-btn admin-btn-sm">
            <span>View All Orders</span>
            <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>

        <div className="admin-table-wrap" tabIndex={0}>
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Order ID</th>
                <th scope="col">Customer</th>
                <th scope="col">University</th>
                <th scope="col">Payment</th>
                <th scope="col">Fulfillment</th>
                <th scope="col" className="admin-table-num">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {recentOrdersPage.orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="admin-table-empty">
                    No customer orders have been placed yet.
                  </td>
                </tr>
              ) : (
                recentOrdersPage.orders.map((order) => (
                  <tr key={order.orderId}>
                    <td>
                      <Link
                        href={`/admin/orders/${encodeURIComponent(order.orderId)}`}
                        className="admin-mono-pill"
                      >
                        {order.orderId}
                      </Link>
                      <div className="caption" style={{ marginTop: "4px" }}>
                        {formatBangkokDateTime(order.createdAt)}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{order.fullName}</div>
                      <div className="caption">{order.phone}</div>
                    </td>
                    <td>{order.universityNameEn}</td>
                    <td>
                      <span
                        className={getAdminPaymentBadgeClass(
                          order.paymentStatus
                        )}
                      >
                        {ADMIN_PAYMENT_LABELS[order.paymentStatus]}
                      </span>
                    </td>
                    <td>
                      <span
                        className={getAdminFulfillmentBadgeClass(
                          order.fulfillmentStatus
                        )}
                      >
                        {ADMIN_FULFILLMENT_LABELS[order.fulfillmentStatus]}
                      </span>
                    </td>
                    <td className="admin-table-num" style={{ fontWeight: 700 }}>
                      {formatThb(order.totalThb)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Catalog Summary */}
      <section
        className="admin-stats-grid"
        aria-label="Catalog hierarchy summary"
      >
        <article className="admin-card">
          <p className="eyebrow">Universities</p>
          <p className="admin-stat-value">{universities.length}</p>
          <p className="caption flush-bottom">
            {`${activeUniversityCount} active on storefront.`}
          </p>
        </article>

        <article className="admin-card">
          <p className="eyebrow">Collections</p>
          <p className="admin-stat-value">{totalCollections}</p>
          <p className="caption flush-bottom">
            Across all universities with per-size surcharges and size charts.
          </p>
        </article>

        <article className="admin-card">
          <p className="eyebrow">Products</p>
          <p className="admin-stat-value">{totalProducts}</p>
          <p className="caption flush-bottom">
            Individual jersey designs/colors with XS–10XL sizing and galleries.
          </p>
        </article>
      </section>
    </AdminShell>
  );
}
