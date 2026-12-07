"use client";

import { usePathname } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";

function inferAdminSectionTitle(pathname: string): string {
  if (pathname === "/admin") return "Dashboard";
  if (pathname.startsWith("/admin/universities/") && pathname.includes("/collections")) {
    return "Collections";
  }
  if (pathname.startsWith("/admin/collections/") && pathname.includes("/products")) {
    return "Products";
  }
  if (pathname.startsWith("/admin/universities")) return "Universities";
  if (pathname.startsWith("/admin/collections")) return "Collections";
  if (pathname.startsWith("/admin/products")) return "Products";
  if (pathname.startsWith("/admin/orders/")) return "Order Details";
  if (pathname.startsWith("/admin/orders")) return "Orders";
  if (pathname.startsWith("/admin/production")) return "Production";
  if (pathname.startsWith("/admin/sales")) return "Sales Summary";
  if (pathname.startsWith("/admin/data")) return "Data";
  if (pathname.startsWith("/admin/settings")) return "Settings";
  return "Staff Admin";
}

export default function AdminLoading() {
  const pathname = usePathname() ?? "/admin";

  if (pathname === "/admin/login") {
    return null;
  }

  return (
    <AdminShell title={inferAdminSectionTitle(pathname)}>
      <div className="admin-loading-skeleton" aria-busy="true" aria-label="Loading section">
        <div className="admin-page-head">
          <div className="admin-page-head-copy" style={{ width: "100%", maxWidth: "460px" }}>
            <div className="admin-skeleton" style={{ height: "12px", width: "120px" }} />
            <div className="admin-skeleton" style={{ height: "30px", width: "240px", marginTop: "8px" }} />
            <div className="admin-skeleton" style={{ height: "14px", width: "100%", marginTop: "8px" }} />
          </div>
        </div>

        <div className="admin-stats-grid">
          <div className="admin-card">
            <div className="admin-skeleton" style={{ height: "12px", width: "96px" }} />
            <div className="admin-skeleton" style={{ height: "28px", width: "112px", marginTop: "10px" }} />
            <div className="admin-skeleton" style={{ height: "12px", width: "75%", marginTop: "10px" }} />
          </div>
          <div className="admin-card">
            <div className="admin-skeleton" style={{ height: "12px", width: "96px" }} />
            <div className="admin-skeleton" style={{ height: "28px", width: "112px", marginTop: "10px" }} />
            <div className="admin-skeleton" style={{ height: "12px", width: "75%", marginTop: "10px" }} />
          </div>
          <div className="admin-card">
            <div className="admin-skeleton" style={{ height: "12px", width: "96px" }} />
            <div className="admin-skeleton" style={{ height: "28px", width: "112px", marginTop: "10px" }} />
            <div className="admin-skeleton" style={{ height: "12px", width: "75%", marginTop: "10px" }} />
          </div>
        </div>

        <div className="admin-card">
          <div className="admin-skeleton" style={{ height: "16px", width: "180px" }} />
          <div className="admin-skeleton" style={{ height: "44px", width: "100%", marginTop: "16px" }} />
          <div className="admin-skeleton" style={{ height: "44px", width: "100%", marginTop: "10px" }} />
          <div className="admin-skeleton" style={{ height: "44px", width: "100%", marginTop: "10px" }} />
        </div>
      </div>
    </AdminShell>
  );
}
