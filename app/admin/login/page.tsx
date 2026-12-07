import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/BrandLogo";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { BRAND } from "@/lib/domain/brand";
import { hasValidAdminSession } from "@/lib/server/auth/admin-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Sign in"
};

export default async function AdminLoginPage() {
  if (await hasValidAdminSession()) {
    redirect("/admin");
  }

  return (
    <div className="admin-login-shell">
      <header className="admin-login-bar">
        <Link href="/" className="admin-login-brand" aria-label={BRAND.name}>
          <BrandLogo variant="header" priority />
        </Link>
        <Link href="/" className="admin-btn admin-btn-ghost admin-btn-sm">
          Storefront
        </Link>
      </header>

      <main id="main-content" className="admin-login-main">
        <section
          className="admin-login-card"
          aria-labelledby="admin-login-heading"
        >
          <div className="admin-login-logo">
            <BrandLogo variant="login" priority />
          </div>
          <div>
            <p className="eyebrow">Staff Back Office</p>
            <h1 id="admin-login-heading" className="display-md">
              Staff Sign In
            </h1>
          </div>
          <p className="body-sm flush-bottom">
            Sign in with the staff password to manage The King-Gallery catalog
            and operations.
          </p>
          <AdminLoginForm />
        </section>
      </main>
    </div>
  );
}
