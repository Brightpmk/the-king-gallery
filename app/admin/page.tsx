import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Building2,
  FolderKanban,
  Settings,
  Shirt
} from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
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

  const universities = await listAdminUniversities();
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
          <p className="eyebrow">Admin Catalog &amp; Settings — Phase 3</p>
          <h2 className="display-md">Storefront Catalog Overview</h2>
          <p className="body-sm flush-bottom">
            Manage universities, collections, per-size surcharges, products,
            galleries, bulk updates, global pricing defaults, shipping fees,
            payment QR, and campus pickup points.
          </p>
        </div>

        <div className="uni-actions-row">
          <Link
            href="/admin/universities"
            className="admin-btn admin-btn-primary"
          >
            <Building2 size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Universities</span>
            <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <Link href="/admin/collections" className="admin-btn">
            <FolderKanban size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Collections</span>
          </Link>
          <Link href="/admin/products" className="admin-btn">
            <Shirt size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Products</span>
          </Link>
          <Link href="/admin/settings" className="admin-btn">
            <Settings size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Settings</span>
          </Link>
        </div>
      </div>

      <section
        className="admin-stats-grid"
        aria-label="Catalog hierarchy summary"
      >
        <article className="admin-card">
          <p className="eyebrow">Universities</p>
          <p className="admin-stat-value">{universities.length}</p>
          <p className="caption flush-bottom">
            {activeUniversityCount} active on storefront.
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
