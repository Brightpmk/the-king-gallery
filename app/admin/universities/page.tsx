import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { UniversityManager } from "@/components/admin/universities/UniversityManager";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";
import { listAdminUniversities } from "@/lib/server/services/university-admin-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Universities"
};

export default async function AdminUniversitiesPage() {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/login");
  }

  const universities = await listAdminUniversities();

  return (
    <AdminShell title="Universities">
      <UniversityManager initialUniversities={universities} />
    </AdminShell>
  );
}
