import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Building2 } from "lucide-react";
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
  const activeCount = universities.filter((u) => u.active).length;
  const artworkConfiguredCount = universities.filter(
    (u) => Boolean(u.logoUrl || u.coverImageUrl)
  ).length;

  return (
    <AdminShell title="Dashboard">
      <div className="admin-page-head">
        <div className="admin-page-head-copy">
          <p className="eyebrow">Admin Foundation — Phase 3A</p>
          <h2 className="display-md">Storefront Catalog Overview</h2>
          <p className="body-sm flush-bottom">
            Manage universities and campus artwork now. Collections, products,
            orders, production, reporting, and store settings unlock in upcoming
            phases.
          </p>
        </div>

        <Link href="/admin/universities" className="admin-btn admin-btn-primary">
          <Building2 size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>Manage Universities</span>
          <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>

      <section
        className="admin-stats-grid"
        aria-label="University catalog summary"
      >
        <article className="admin-card">
          <p className="eyebrow">Total Universities</p>
          <p className="admin-stat-value">{universities.length}</p>
          <p className="caption flush-bottom">
            Dynamic university campuses configured in Supabase.
          </p>
        </article>

        <article className="admin-card">
          <p className="eyebrow">Active on Storefront</p>
          <p className="admin-stat-value">{activeCount}</p>
          <p className="caption flush-bottom">
            Visible universities eligible for storefront browsing.
          </p>
        </article>

        <article className="admin-card">
          <p className="eyebrow">With Artwork</p>
          <p className="admin-stat-value">{artworkConfiguredCount}</p>
          <p className="caption flush-bottom">
            Universities with a logo or cover uploaded to public Blob storage.
          </p>
        </article>
      </section>
    </AdminShell>
  );
}
