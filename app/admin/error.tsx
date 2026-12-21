"use client";

import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";

export default function AdminErrorBoundary({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <AdminShell title="Staff Admin">
      <section className="admin-card" role="alert" aria-labelledby="admin-error-heading">
        <div className="admin-page-head">
          <div className="admin-page-head-copy">
            <p className="eyebrow">Operations Error</p>
            <h2 id="admin-error-heading" className="display-md">
              Unable to load admin section
            </h2>
            <p className="body-sm flush-bottom">
              A temporary server or database error prevented this page from
              loading. Try again or return to the dashboard.
            </p>
          </div>
        </div>

        <div className="uni-actions-row" style={{ marginTop: "16px" }}>
          <button
            type="button"
            className="admin-btn admin-btn-primary"
            onClick={() => reset()}
          >
            <AlertCircle size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Try again</span>
          </button>
          <Link href="/admin" className="admin-btn">
            Return to Dashboard
          </Link>
        </div>
      </section>
    </AdminShell>
  );
}
