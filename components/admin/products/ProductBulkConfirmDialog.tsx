"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, Check, Eye, EyeOff, Tag, X } from "lucide-react";
import type { AdminProductRecord } from "@/lib/server/supabase/product-admin-repository";

export type BulkProductDialogMode = "set_price" | "activate" | "deactivate";

type ProductBulkConfirmDialogProps = {
  collectionId: string;
  collectionName: string;
  collectionDefaultPriceThb: number;
  mode: BulkProductDialogMode;
  targetProducts: AdminProductRecord[];
  onClose: () => void;
  onApplied: (
    message: string,
    products?: AdminProductRecord[]
  ) => void | Promise<void>;
};

export function ProductBulkConfirmDialog({
  collectionId,
  collectionName,
  collectionDefaultPriceThb,
  mode,
  targetProducts,
  onClose,
  onApplied
}: ProductBulkConfirmDialogProps) {
  const [priceInput, setPriceInput] = useState(
    String(collectionDefaultPriceThb)
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submitting, onClose]);

  const parsedPrice = Number(priceInput);
  const validPrice =
    mode !== "set_price" ||
    (priceInput.trim() !== "" &&
      Number.isSafeInteger(parsedPrice) &&
      parsedPrice > 0 &&
      parsedPrice <= 100_000);

  const count = targetProducts.length;
  const noun = count === 1 ? "product" : "products";

  async function handleConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (count === 0) return;

    if (mode === "set_price" && !validPrice) {
      setFieldErrors({
        basePriceThb: "Base price must be an integer between 1 and 100,000 THB."
      });
      return;
    }

    setSubmitting(true);
    setError("");
    setFieldErrors({});

    try {
      const requestBody =
        mode === "set_price"
          ? {
              collectionId,
              productIds: targetProducts.map((p) => p.id),
              action: "set_price",
              basePriceThb: parsedPrice
            }
          : {
              collectionId,
              productIds: targetProducts.map((p) => p.id),
              action: "set_active",
              active: mode === "activate"
            };

      const response = await fetch("/api/admin/products/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody)
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        updatedCount?: number;
        products?: AdminProductRecord[];
        message?: string;
        fieldErrors?: Record<string, string>;
      };

      if (!response.ok || !payload.ok) {
        if (payload.fieldErrors) {
          setFieldErrors(payload.fieldErrors);
        }
        setError(payload.message || "Unable to apply bulk product update.");
        return;
      }

      const updatedCount = payload.updatedCount ?? count;
      const updatedNoun = updatedCount === 1 ? "product" : "products";

      const successMessage =
        mode === "set_price"
          ? `Updated base price to ฿${parsedPrice} for ${updatedCount} ${updatedNoun} in "${collectionName}".`
          : mode === "activate"
            ? `Activated ${updatedCount} ${updatedNoun} in "${collectionName}".`
            : `Deactivated ${updatedCount} ${updatedNoun} in "${collectionName}".`;

      await onApplied(successMessage, payload.products);
      onClose();
    } catch {
      setError("Network error while applying bulk product update.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-product-dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="admin-modal admin-modal-wide">
        <div className="admin-modal-head">
          <div>
            <p className="eyebrow">Bulk Action Confirmation — {collectionName}</p>
            <h2 id="bulk-product-dialog-title">
              {mode === "set_price"
                ? `Update Price for ${count} ${noun}`
                : mode === "activate"
                  ? `Activate ${count} ${noun}`
                  : `Deactivate ${count} ${noun}`}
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

        <form className="admin-form-stack" onSubmit={handleConfirm} noValidate>
          {mode === "set_price" ? (
            <div className="admin-field">
              <label htmlFor="bulk-new-price" className="admin-label">
                New Base Price (THB)
              </label>
              <input
                id="bulk-new-price"
                type="number"
                min={1}
                max={100000}
                step={1}
                required
                autoFocus
                className="admin-input"
                value={priceInput}
                onChange={(event) => {
                  setPriceInput(event.target.value);
                  setFieldErrors({});
                }}
              />
              <span className="caption">
                Collection default price is ฿{collectionDefaultPriceThb}.
                Collection size surcharges and existing customer orders remain
                unchanged.
              </span>
              {fieldErrors.basePriceThb ? (
                <span className="admin-field-error">
                  {fieldErrors.basePriceThb}
                </span>
              ) : null}
            </div>
          ) : (
            <div className="admin-alert admin-alert-warn">
              <div className="admin-inline-alert-row">
                <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {mode === "activate"
                    ? `All ${count} selected ${noun} will become active and purchasable whenever "${collectionName}" and its university are active.`
                    : `All ${count} selected ${noun} will be hidden from purchase on the storefront. Historical orders are never affected.`}
                </span>
              </div>
            </div>
          )}

          <div className="admin-field">
            <span className="admin-label">
              Affected Products ({count})
            </span>
            <ul className="bulk-preview-list">
              {targetProducts.map((product) => (
                <li key={product.id} className="bulk-preview-row">
                  <div className="bulk-preview-name">
                    <strong>{product.name}</strong>
                    <span className="caption">{product.color}</span>
                  </div>
                  <div className="bulk-preview-change">
                    {mode === "set_price" ? (
                      validPrice ? (
                        product.basePriceThb === parsedPrice ? (
                          <span className="caption">
                            ฿{product.basePriceThb} (unchanged)
                          </span>
                        ) : (
                          <span>
                            ฿{product.basePriceThb} →{" "}
                            <strong>฿{parsedPrice}</strong>
                          </span>
                        )
                      ) : (
                        <span className="caption">฿{product.basePriceThb}</span>
                      )
                    ) : (
                      <span>
                        {product.active ? "Active" : "Inactive"} →{" "}
                        <strong>
                          {mode === "activate" ? "Active" : "Inactive"}
                        </strong>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {error ? (
            <div className="admin-alert admin-alert-bad" role="alert">
              <span>{error}</span>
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
              className={`admin-btn ${
                mode === "deactivate" ? "admin-btn-danger" : "admin-btn-primary"
              }`}
              disabled={submitting || !validPrice}
            >
              {mode === "set_price" ? (
                <Tag size={15} strokeWidth={1.75} aria-hidden="true" />
              ) : mode === "activate" ? (
                <Eye size={15} strokeWidth={1.75} aria-hidden="true" />
              ) : mode === "deactivate" ? (
                <EyeOff size={15} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Check size={15} strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? "Applying…"
                  : mode === "set_price"
                    ? `Confirm Price Update (${count})`
                    : mode === "activate"
                      ? `Confirm Activate (${count})`
                      : `Confirm Deactivate (${count})`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
