"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { SizeSurchargeMap } from "@/lib/domain/catalog";
import { JERSEY_SIZES, type JerseySize } from "@/lib/domain/sizes";
import type { AdminProductRecord } from "@/lib/server/supabase/product-admin-repository";

type ProductFormDialogProps = {
  mode: "create" | "edit";
  collectionId: string;
  collectionSlug: string;
  collectionName: string;
  collectionDefaultPriceThb: number;
  collectionSizeSurcharges: SizeSurchargeMap;
  product: AdminProductRecord | null;
  onClose: () => void;
  onSaved: (
    message: string,
    saved?: AdminProductRecord
  ) => void | Promise<void>;
};

const STANDARD_SIZES: readonly JerseySize[] = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "2XL"
];

function suggestProductId(
  collectionSlug: string,
  name: string,
  color: string
): string {
  const parts = [collectionSlug, name, color]
    .map((part) =>
      part
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
    )
    .filter(Boolean);
  return parts.join("-").slice(0, 64);
}

export function ProductFormDialog({
  mode,
  collectionId,
  collectionSlug,
  collectionName,
  collectionDefaultPriceThb,
  collectionSizeSurcharges,
  product,
  onClose,
  onSaved
}: ProductFormDialogProps) {
  const [productId, setProductId] = useState(product?.productId ?? "");
  const [name, setName] = useState(product?.name ?? "");
  const [color, setColor] = useState(product?.color ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [basePriceInput, setBasePriceInput] = useState(
    String(product?.basePriceThb ?? collectionDefaultPriceThb)
  );
  const [selectedSizes, setSelectedSizes] = useState<JerseySize[]>(
    product?.availableSizes ?? [...STANDARD_SIZES]
  );
  const [active, setActive] = useState(product?.active ?? false);
  const [idEditedManually, setIdEditedManually] = useState(mode === "edit");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, submitting]);

  function updateAutoId(nextName: string, nextColor: string) {
    if (mode === "create" && !idEditedManually) {
      setProductId(suggestProductId(collectionSlug, nextName, nextColor));
    }
  }

  function toggleSize(size: JerseySize) {
    setSelectedSizes((prev) => {
      if (prev.includes(size)) {
        return prev.filter((item) => item !== size);
      }
      return JERSEY_SIZES.filter((s) => s === size || prev.includes(s));
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError("");

    try {
      const endpoint =
        mode === "create"
          ? "/api/admin/products"
          : `/api/admin/products/${product?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(mode === "create" ? { collectionId, productId } : {}),
          name,
          color,
          description: description.trim() || null,
          basePriceThb: Number(basePriceInput),
          availableSizes: selectedSizes,
          active
        })
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        product?: AdminProductRecord;
        message?: string;
        fieldErrors?: Record<string, string>;
      };

      if (!response.ok || !payload.ok) {
        if (payload.fieldErrors) {
          setFieldErrors(payload.fieldErrors);
        }
        setFormError(payload.message || "Unable to save product.");
        return;
      }

      await onSaved(
        mode === "create"
          ? `Created product "${name.trim()} (${color.trim()})".`
          : `Updated product "${name.trim()} (${color.trim()})".`,
        payload.product
      );
      onClose();
    } catch {
      setFormError("Network error while saving product.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="admin-modal admin-modal-wide">
        <div className="admin-modal-head">
          <div>
            <p className="eyebrow">{collectionName}</p>
            <h2 id="product-dialog-title">
              {mode === "create"
                ? "Add Product"
                : `Edit ${product?.name ?? "Product"}`}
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
          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="prod-name" className="admin-label">
                Product Name
              </label>
              <input
                id="prod-name"
                type="text"
                className="admin-input"
                placeholder="e.g. Classic Jersey"
                maxLength={120}
                required
                autoFocus
                value={name}
                onChange={(event) => {
                  const next = event.target.value;
                  setName(next);
                  updateAutoId(next, color);
                }}
              />
              {fieldErrors.name ? (
                <p className="admin-field-error">{fieldErrors.name}</p>
              ) : null}
            </div>

            <div className="admin-field">
              <label htmlFor="prod-color" className="admin-label">
                Color / Design Variant
              </label>
              <input
                id="prod-color"
                type="text"
                className="admin-input"
                placeholder="e.g. Obsidian Black"
                maxLength={80}
                required
                value={color}
                onChange={(event) => {
                  const next = event.target.value;
                  setColor(next);
                  updateAutoId(name, next);
                }}
              />
              {fieldErrors.color ? (
                <p className="admin-field-error">{fieldErrors.color}</p>
              ) : null}
            </div>
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="prod-id" className="admin-label">
                Product ID {mode === "edit" ? "(Immutable)" : ""}
              </label>
              <input
                id="prod-id"
                type="text"
                className="admin-input"
                placeholder="e.g. FRESHY26-CLASSIC-BLACK"
                maxLength={64}
                required
                disabled={mode === "edit"}
                value={productId}
                onChange={(event) => {
                  setIdEditedManually(true);
                  setProductId(event.target.value);
                }}
              />
              <p className="caption flush-bottom">
                Stable public URL & order snapshot ID (`/products/ID`). Cannot
                be changed after creation.
              </p>
              {fieldErrors.productId ? (
                <p className="admin-field-error">{fieldErrors.productId}</p>
              ) : null}
            </div>

            <div className="admin-field">
              <label htmlFor="prod-price" className="admin-label">
                Actual Base Price (THB)
              </label>
              <input
                id="prod-price"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required
                className="admin-input"
                value={basePriceInput}
                onChange={(event) => setBasePriceInput(event.target.value)}
              />
              <p className="caption flush-bottom">
                Prefilled from collection default (฿{collectionDefaultPriceThb}
                ). Saved independently on this product.
              </p>
              {fieldErrors.basePriceThb ? (
                <p className="admin-field-error">{fieldErrors.basePriceThb}</p>
              ) : null}
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="prod-desc" className="admin-label">
              Description (Optional)
            </label>
            <textarea
              id="prod-desc"
              className="admin-textarea"
              rows={2}
              maxLength={1000}
              placeholder="Optional fabric, fit, or design notes"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
            {fieldErrors.description ? (
              <p className="admin-field-error">{fieldErrors.description}</p>
            ) : null}
          </div>

          <div className="admin-field">
            <div className="uni-title-row">
              <span className="admin-label">
                Available Sizes ({selectedSizes.length} selected)
              </span>
              <div className="uni-actions-row">
                <button
                  type="button"
                  className="admin-btn admin-btn-ghost admin-btn-sm"
                  onClick={() => setSelectedSizes([...STANDARD_SIZES])}
                >
                  XS–2XL
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-ghost admin-btn-sm"
                  onClick={() => setSelectedSizes([...JERSEY_SIZES])}
                >
                  All (XS–10XL)
                </button>
              </div>
            </div>

            <div className="size-picker-grid" role="group" aria-label="Available jersey sizes">
              {JERSEY_SIZES.map((size) => {
                const checked = selectedSizes.includes(size);
                const surcharge = collectionSizeSurcharges[size] ?? 0;

                return (
                  <button
                    key={size}
                    type="button"
                    className="size-pill-btn"
                    aria-pressed={checked}
                    data-selected={checked ? "true" : "false"}
                    onClick={() => toggleSize(size)}
                  >
                    <span>{size}</span>
                    {surcharge > 0 ? (
                      <small className="size-pill-fee">+฿{surcharge}</small>
                    ) : null}
                  </button>
                );
              })}
            </div>
            {fieldErrors.availableSizes ? (
              <p className="admin-field-error">{fieldErrors.availableSizes}</p>
            ) : null}
          </div>

          <label className="admin-checkbox-row">
            <input
              type="checkbox"
              className="admin-checkbox"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
            />
            <span className="admin-label">
              Active (purchasable when collection & university are active)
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
                  ? "Create Product"
                  : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
