import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2 } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import { listUniversities } from "@/lib/server/supabase/catalog-repository";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Collections"
};

export default async function AdminCollectionsIndexPage() {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const universities = await listUniversities();
  const first = universities[0];
  if (first) {
    redirect(`/admin/universities/${first.id}/collections`);
  }

  return (
    <AdminShell title="Collections">
      <section className="admin-empty-state" aria-label="No universities configured">
        <Building2 size={28} strokeWidth={1.5} aria-hidden="true" />
        <h2 className="display-md">Create a university first</h2>
        <p className="body-sm flush-bottom">
          Collections belong to a university. Add at least one university before
          creating collections.
        </p>
        <Link href="/admin/universities" className="admin-btn admin-btn-primary">
          Go to Universities
        </Link>
      </section>
    </AdminShell>
  );
}
