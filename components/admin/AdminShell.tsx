"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  BarChart3,
  Building2,
  ClipboardList,
  Database,
  Factory,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shirt,
  Store,
  X,
  type LucideIcon
} from "lucide-react";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { BRAND } from "@/lib/domain/brand";

type AdminNavItem = {
  href: string;
  label: string;
  Icon: LucideIcon;
  enabled: boolean;
  phaseLabel?: string;
};

const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { href: "/admin", label: "Dashboard", Icon: LayoutDashboard, enabled: true },
  {
    href: "/admin/universities",
    label: "Universities",
    Icon: Building2,
    enabled: true
  },
  {
    href: "/admin/collections",
    label: "Collections",
    Icon: FolderKanban,
    enabled: true
  },
  {
    href: "/admin/products",
    label: "Products",
    Icon: Shirt,
    enabled: true
  },
  {
    href: "/admin/orders",
    label: "Orders",
    Icon: ClipboardList,
    enabled: false,
    phaseLabel: "P6"
  },
  {
    href: "/admin/production",
    label: "Production",
    Icon: Factory,
    enabled: false,
    phaseLabel: "P6"
  },
  {
    href: "/admin/sales",
    label: "Sales Summary",
    Icon: BarChart3,
    enabled: false,
    phaseLabel: "P6"
  },
  {
    href: "/admin/data",
    label: "Data",
    Icon: Database,
    enabled: false,
    phaseLabel: "P6"
  },
  {
    href: "/admin/settings",
    label: "Settings",
    Icon: Settings,
    enabled: false,
    phaseLabel: "3C"
  }
];

export function AdminShell({
  title,
  children
}: {
  title: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } finally {
      router.replace("/admin/login");
      router.refresh();
    }
  }

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-topbar-left">
          <button
            type="button"
            className="admin-menu-trigger"
            aria-label={drawerOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={drawerOpen}
            aria-controls="admin-sidebar-navigation"
            onClick={() => setDrawerOpen((prev) => !prev)}
          >
            <Menu size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <div className="admin-topbar-title">
            <p className="eyebrow">{BRAND.wordmark}</p>
            <h1>{title}</h1>
          </div>
        </div>

        <div className="admin-topbar-actions">
          <ThemeSwitcher scope="admin" ariaLabel="เลือกธีมระบบแอดมิน" />
          <button
            type="button"
            className="admin-btn admin-btn-sm"
            onClick={handleLogout}
            disabled={loggingOut}
            aria-label="Sign out"
          >
            <LogOut size={15} strokeWidth={1.75} aria-hidden="true" />
            <span className="admin-signout-label">
              {loggingOut ? "Signing out…" : "Sign out"}
            </span>
          </button>
        </div>
      </header>

      <div className="admin-body">
        {drawerOpen ? (
          <button
            type="button"
            className="admin-backdrop"
            aria-label="Close navigation drawer"
            onClick={() => setDrawerOpen(false)}
          />
        ) : null}

        <aside
          id="admin-sidebar-navigation"
          className="admin-sidebar"
          data-open={drawerOpen ? "true" : "false"}
          aria-label="Admin navigation"
        >
          <div className="admin-sidebar-head">
            <div className="admin-sidebar-brand">
              <div className="admin-brand-mark" aria-hidden="true">
                KG
              </div>
              <div>
                <p className="eyebrow">Staff Admin</p>
              </div>
            </div>
            <button
              type="button"
              className="admin-btn admin-btn-ghost admin-btn-icon admin-sidebar-close"
              aria-label="Close navigation menu"
              onClick={() => setDrawerOpen(false)}
            >
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <nav className="admin-sidebar-nav" aria-label="Admin sections">
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.Icon;
              if (!item.enabled) {
                return (
                  <span
                    key={item.href}
                    className="admin-nav-upcoming"
                    aria-disabled="true"
                  >
                    <span className="admin-nav-item-main">
                      <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.phaseLabel ? (
                      <span className="admin-nav-pill">{item.phaseLabel}</span>
                    ) : null}
                  </span>
                );
              }

              const isUniversityCollectionsRoute =
                /^\/admin\/universities\/[^/]+\/collections(?:\/|$)/.test(
                  pathname
                );
              const isCollectionProductsRoute =
                /^\/admin\/collections\/[^/]+\/products(?:\/|$)/.test(pathname);

              const active =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : item.href === "/admin/universities"
                    ? (pathname === "/admin/universities" ||
                        pathname.startsWith("/admin/universities/")) &&
                      !isUniversityCollectionsRoute
                    : item.href === "/admin/collections"
                      ? pathname === "/admin/collections" ||
                        isUniversityCollectionsRoute ||
                        (pathname.startsWith("/admin/collections/") &&
                          !isCollectionProductsRoute)
                      : item.href === "/admin/products"
                        ? pathname === "/admin/products" ||
                          pathname.startsWith("/admin/products/") ||
                          isCollectionProductsRoute
                        : pathname === item.href ||
                          pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="admin-nav-link"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setDrawerOpen(false)}
                >
                  <span className="admin-nav-item-main">
                    <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="admin-sidebar-foot">
            <Link
              href="/"
              className="admin-btn admin-btn-sm"
              onClick={() => setDrawerOpen(false)}
            >
              <Store size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>View Storefront</span>
            </Link>
          </div>
        </aside>

        <main id="main-content" className="admin-content">
          <div className="admin-container">{children}</div>
        </main>
      </div>
    </div>
  );
}
