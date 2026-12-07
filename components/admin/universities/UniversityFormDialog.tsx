"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { University } from "@/lib/domain/catalog";
import type { AdminUniversityRecord } from "@/lib/server/supabase/university-admin-repository";

type UniversityFormValues = {
  nameTh: string;
  nameEn: string;
  slug: string;
  active: boolean;
};

type UniversityFormDialogProps = {
  mode: "create" | "edit";
  university: AdminUniversityRecord | null;
  onClose: () => void;
  onSaved: (message: string, saved?: University) => void | Promise<void>;
};

function suggestSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function UniversityFormDialog({
  mode,
  university,
  onClose,
  onSaved
}: UniversityFormDialogProps) {
  const [values, setValues] = useState<UniversityFormValues>({
    nameTh: university?.nameTh ?? "",
    nameEn: university?.nameEn ?? "",
    slug: university?.slug ?? "",
    active: university?.active ?? true
  });
  const [slugEditedManually, setSlugEditedManually] = useState(mode === "edit");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting]);

  function handleNameEnChange(nextNameEn: string) {
    setValues((prev) => ({
      ...prev,
      nameEn: nextNameEn,
      slug: slugEditedManually ? prev.slug : suggestSlug(nextNameEn)
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError("");

    try {
      const endpoint =
        mode === "create"
          ? "/api/admin/universities"
          : `/api/admin/universities/${university?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        university?: University;
        message?: string;
        fieldErrors?: Record<string, string>;
      };

      if (!response.ok || !payload.ok) {
        if (payload.fieldErrors) {
          setFieldErrors(payload.fieldErrors);
        }
        setFormError(payload.message || "Unable to save university.");
        return;
      }

      await onSaved(
        mode === "create"
          ? `Created university "${values.nameEn.trim()}".`
          : `Updated university "${values.nameEn.trim()}".`,
        payload.university
      );
      onClose();
    } catch {
      setFormError("Network error while saving university.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="university-dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="admin-modal">
        <div className="admin-modal-head">
          <div>
            <p className="eyebrow">
              {mode === "create" ? "New University" : "Edit University"}
            </p>
            <h2 id="university-dialog-title">
              {mode === "create"
                ? "Add University"
                : university?.nameEn || "Edit University"}
            </h2>
          </div>
          <button
            type="button"
            className="admin-btn admin-btn-ghost admin-btn-icon"
            aria-label="Close dialog"
            onClick={onClose}
            disabled={submitting}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form className="admin-login-form" onSubmit={handleSubmit}>
          <div className="admin-field">
            <label htmlFor="uni-name-en" className="admin-label">
              English Name
            </label>
            <input
              id="uni-name-en"
              type="text"
              className="admin-input"
              placeholder="e.g. Bangmod (KMUTT)"
              maxLength={120}
              required
              autoFocus
              value={values.nameEn}
              onChange={(event) => handleNameEnChange(event.target.value)}
            />
            {fieldErrors.nameEn ? (
              <p className="admin-field-error">{fieldErrors.nameEn}</p>
            ) : null}
          </div>

          <div className="admin-field">
            <label htmlFor="uni-name-th" className="admin-label">
              Thai Name
            </label>
            <input
              id="uni-name-th"
              type="text"
              className="admin-input"
              placeholder="e.g. พระจอมเกล้าธนบุรี (บางมด)"
              maxLength={120}
              required
              value={values.nameTh}
              onChange={(event) =>
                setValues((prev) => ({ ...prev, nameTh: event.target.value }))
              }
            />
            {fieldErrors.nameTh ? (
              <p className="admin-field-error">{fieldErrors.nameTh}</p>
            ) : null}
          </div>

          <div className="admin-field">
            <label htmlFor="uni-slug" className="admin-label">
              URL Slug
            </label>
            <input
              id="uni-slug"
              type="text"
              className="admin-input"
              placeholder="e.g. bangmod"
              maxLength={64}
              required
              value={values.slug}
              onChange={(event) => {
                setSlugEditedManually(true);
                setValues((prev) => ({ ...prev, slug: event.target.value }));
              }}
            />
            <p className="caption flush-bottom">
              Lowercase letters, numbers, and hyphens only. Used in storefront
              URLs (`/shop/slug`).
            </p>
            {fieldErrors.slug ? (
              <p className="admin-field-error">{fieldErrors.slug}</p>
            ) : null}
          </div>

          <label className="admin-checkbox-row">
            <input
              type="checkbox"
              className="admin-checkbox"
              checked={values.active}
              onChange={(event) =>
                setValues((prev) => ({ ...prev, active: event.target.checked }))
              }
            />
            <span className="admin-label">
              Active (visible on storefront)
            </span>
          </label>

          {formError ? (
            <div className="admin-alert admin-alert-bad" role="alert">
              <span>{formError}</span>
            </div>
          ) : null}

          <div className="admin-modal-actions">
            <button
              type="button"
              className="admin-btn"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="admin-btn admin-btn-primary"
              disabled={submitting}
            >
              {submitting
                ? "Saving…"
                : mode === "create"
                  ? "Create University"
                  : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
