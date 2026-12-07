"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ImageIcon, X } from "lucide-react";
import { StoreImage } from "@/components/StoreImage";
import {
  DEFAULT_COLLECTION_COVER_DISPLAY,
  DEFAULT_PRODUCT_CARD_DISPLAY,
  IMAGE_ASPECT_RATIO_OPTIONS,
  IMAGE_FIT_MODE_OPTIONS,
  getCssAspectRatio,
  type ImageAspectRatio,
  type ImageFitMode,
  type SizeSurchargeMap
} from "@/lib/domain/catalog";
import { JERSEY_SIZES, type JerseySize } from "@/lib/domain/sizes";
import type { AdminCollectionRecord } from "@/lib/server/supabase/collection-admin-repository";

type CollectionFormDialogProps = {
  mode: "create" | "edit";
  universityId: string;
  universityName: string;
  collection: AdminCollectionRecord | null;
  defaultPriceThb: number | null;
  defaultSizeSurcharges: SizeSurchargeMap;
  onClose: () => void;
  onSaved: (
    message: string,
    saved?: AdminCollectionRecord
  ) => void | Promise<void>;
};

function suggestSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function CollectionFormDialog({
  mode,
  universityId,
  universityName,
  collection,
  defaultPriceThb,
  defaultSizeSurcharges,
  onClose,
  onSaved
}: CollectionFormDialogProps) {
  const [name, setName] = useState(collection?.name ?? "");
  const [slug, setSlug] = useState(collection?.slug ?? "");
  const [description, setDescription] = useState(collection?.description ?? "");
  const [priceInput, setPriceInput] = useState(
    collection
      ? String(collection.defaultPriceThb)
      : defaultPriceThb !== null
        ? String(defaultPriceThb)
        : ""
  );
  const [active, setActive] = useState(collection?.active ?? false);
  const [showWhenClosed, setShowWhenClosed] = useState(
    collection?.showWhenClosed ?? false
  );
  const [coverAspectRatio, setCoverAspectRatio] = useState<ImageAspectRatio>(
    collection?.coverImageAspectRatio ??
      DEFAULT_COLLECTION_COVER_DISPLAY.aspectRatio
  );
  const [coverFit, setCoverFit] = useState<ImageFitMode>(
    collection?.coverImageFit ?? DEFAULT_COLLECTION_COVER_DISPLAY.fit
  );
  const [productAspectRatio, setProductAspectRatio] =
    useState<ImageAspectRatio>(
      collection?.productImageAspectRatio ??
        DEFAULT_PRODUCT_CARD_DISPLAY.aspectRatio
    );
  const [productFit, setProductFit] = useState<ImageFitMode>(
    collection?.productImageFit ?? DEFAULT_PRODUCT_CARD_DISPLAY.fit
  );
  const [surcharges, setSurcharges] = useState<Record<JerseySize, string>>(
    () => {
      const source = collection?.sizeSurcharges ?? defaultSizeSurcharges;
      return Object.fromEntries(
        JERSEY_SIZES.map((size) => [size, String(source[size] ?? 0)])
      ) as Record<JerseySize, string>;
    }
  );
  const [slugEdited, setSlugEdited] = useState(mode === "edit");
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

  function handleNameChange(next: string) {
    setName(next);
    if (!slugEdited) {
      setSlug(suggestSlug(next));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError("");

    const surchargeNumbers = Object.fromEntries(
      JERSEY_SIZES.map((size) => [
        size,
        surcharges[size].trim() === "" ? 0 : Number(surcharges[size])
      ])
    );

    try {
      const endpoint =
        mode === "create"
          ? "/api/admin/collections"
          : `/api/admin/collections/${collection?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(mode === "create" ? { universityId } : {}),
          name,
          slug,
          description: description.trim() || null,
          defaultPriceThb: Number(priceInput),
          active,
          showWhenClosed,
          coverImageAspectRatio: coverAspectRatio,
          coverImageFit: coverFit,
          productImageAspectRatio: productAspectRatio,
          productImageFit: productFit,
          sizeSurcharges: surchargeNumbers
        })
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        collection?: AdminCollectionRecord;
        message?: string;
        fieldErrors?: Record<string, string>;
      };

      if (!response.ok || !payload.ok) {
        if (payload.fieldErrors) {
          setFieldErrors(payload.fieldErrors);
        }
        setFormError(payload.message || "Unable to save collection.");
        return;
      }

      await onSaved(
        mode === "create"
          ? `Created collection "${name.trim()}".`
          : `Updated collection "${name.trim()}".`,
        payload.collection
      );
      onClose();
    } catch {
      setFormError("Network error while saving collection.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collection-dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="admin-modal admin-modal-wide">
        <div className="admin-modal-head">
          <div>
            <p className="eyebrow">{universityName}</p>
            <h2 id="collection-dialog-title">
              {mode === "create"
                ? "Add Collection"
                : `Edit ${collection?.name ?? "Collection"}`}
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
              <label htmlFor="col-name" className="admin-label">
                Collection Name
              </label>
              <input
                id="col-name"
                type="text"
                className="admin-input"
                placeholder="e.g. Freshy 2026 Monochrome"
                maxLength={120}
                required
                autoFocus
                value={name}
                onChange={(event) => handleNameChange(event.target.value)}
              />
              {fieldErrors.name ? (
                <p className="admin-field-error">{fieldErrors.name}</p>
              ) : null}
            </div>

            <div className="admin-field">
              <label htmlFor="col-slug" className="admin-label">
                Collection Slug
              </label>
              <input
                id="col-slug"
                type="text"
                className="admin-input"
                placeholder="e.g. freshy-2026"
                maxLength={64}
                required
                value={slug}
                onChange={(event) => {
                  setSlugEdited(true);
                  setSlug(event.target.value);
                }}
              />
              {fieldErrors.slug ? (
                <p className="admin-field-error">{fieldErrors.slug}</p>
              ) : null}
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="col-description" className="admin-label">
              Description (Optional)
            </label>
            <textarea
              id="col-description"
              className="admin-textarea"
              rows={2}
              maxLength={1000}
              placeholder="Optional collection notes shown on the storefront"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
            {fieldErrors.description ? (
              <p className="admin-field-error">{fieldErrors.description}</p>
            ) : null}
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="col-default-price" className="admin-label">
                Default Product Price (THB)
              </label>
              <input
                id="col-default-price"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required
                className="admin-input"
                placeholder="e.g. 450"
                value={priceInput}
                onChange={(event) => setPriceInput(event.target.value)}
              />
              <p className="caption flush-bottom">
                Prefills new products in this collection; editing does not
                silently reprice existing products.
              </p>
              {fieldErrors.defaultPriceThb ? (
                <p className="admin-field-error">
                  {fieldErrors.defaultPriceThb}
                </p>
              ) : null}
            </div>

            <div className="admin-field">
              <span className="admin-label">Ordering & Visibility</span>
              <label className="admin-checkbox-row">
                <input
                  type="checkbox"
                  className="admin-checkbox"
                  checked={active}
                  onChange={(event) => setActive(event.target.checked)}
                />
                <span className="body-sm">Open for pre-order (Active)</span>
              </label>
              <label className="admin-checkbox-row">
                <input
                  type="checkbox"
                  className="admin-checkbox"
                  checked={showWhenClosed}
                  onChange={(event) => setShowWhenClosed(event.target.checked)}
                />
                <span className="body-sm">
                  Show as Closed when inactive (unorderable)
                </span>
              </label>
            </div>
          </div>

          <div className="admin-field">
            <span className="admin-label">Image Display Settings</span>
            <p className="caption flush-bottom">
              Control storefront framing for this collection&apos;s cover card
              and product cards without modifying uploaded image files. Product
              detail galleries and fullscreen viewers always display complete
              images.
            </p>

            <div className="display-settings-grid">
              <ImageDisplayConfigCard
                idPrefix="col-cover"
                title="Collection Cover Display"
                subtitle="Shown on the university collection selector"
                aspectRatio={coverAspectRatio}
                fit={coverFit}
                onAspectRatioChange={setCoverAspectRatio}
                onFitChange={setCoverFit}
                previewImageUrl={collection?.coverImageUrl ?? null}
                previewTitle={name.trim() || "Collection Name"}
                previewMeta="Collection Card"
                emptyHint="Upload a collection cover image after saving to preview with your own artwork."
                aspectError={fieldErrors.coverImageAspectRatio}
                fitError={fieldErrors.coverImageFit}
              />

              <ImageDisplayConfigCard
                idPrefix="col-product"
                title="Product Card Image Display"
                subtitle="Applied to all product cards in this collection"
                aspectRatio={productAspectRatio}
                fit={productFit}
                onAspectRatioChange={setProductAspectRatio}
                onFitChange={setProductFit}
                previewImageUrl={collection?.sampleProductImageUrl ?? null}
                previewTitle="Sample Jersey Design"
                previewMeta={`฿${priceInput || defaultPriceThb || 450}`}
                emptyHint="Add a product with an uploaded photo to preview with a real jersey image."
                aspectError={fieldErrors.productImageAspectRatio}
                fitError={fieldErrors.productImageFit}
              />
            </div>
          </div>

          <div className="admin-field">
            <span className="admin-label">
              Per-Size Surcharges (Integer THB, XS–10XL)
            </span>
            <p className="caption flush-bottom">
              Added to each product&apos;s base price for future orders in this
              collection. Use 0 for no extra charge.
            </p>
            <div className="surcharge-grid">
              {JERSEY_SIZES.map((size) => (
                <div key={size} className="surcharge-cell">
                  <label htmlFor={`surcharge-${size}`} className="caption">
                    {size}
                  </label>
                  <input
                    id={`surcharge-${size}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    className="admin-input admin-input-compact"
                    value={surcharges[size]}
                    onChange={(event) =>
                      setSurcharges((prev) => ({
                        ...prev,
                        [size]: event.target.value
                      }))
                    }
                  />
                  {fieldErrors[`surcharge.${size}`] ? (
                    <p className="admin-field-error">
                      {fieldErrors[`surcharge.${size}`]}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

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
                  ? "Create Collection"
                  : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

type ImageDisplayConfigCardProps = {
  idPrefix: string;
  title: string;
  subtitle: string;
  aspectRatio: ImageAspectRatio;
  fit: ImageFitMode;
  onAspectRatioChange: (next: ImageAspectRatio) => void;
  onFitChange: (next: ImageFitMode) => void;
  previewImageUrl: string | null;
  previewTitle: string;
  previewMeta: string;
  emptyHint: string;
  aspectError?: string;
  fitError?: string;
};

function ImageDisplayConfigCard({
  idPrefix,
  title,
  subtitle,
  aspectRatio,
  fit,
  onAspectRatioChange,
  onFitChange,
  previewImageUrl,
  previewTitle,
  previewMeta,
  emptyHint,
  aspectError,
  fitError
}: ImageDisplayConfigCardProps) {
  const isAuto = aspectRatio === "auto";
  const cssRatio = getCssAspectRatio(aspectRatio);

  return (
    <div className="display-settings-card">
      <div className="display-settings-head">
        <span className="admin-label">{title}</span>
        <span className="caption">{subtitle}</span>
      </div>

      <div className="admin-field">
        <label htmlFor={`${idPrefix}-aspect`} className="caption">
          Aspect Ratio
        </label>
        <select
          id={`${idPrefix}-aspect`}
          className="admin-input"
          value={aspectRatio}
          onChange={(event) =>
            onAspectRatioChange(event.target.value as ImageAspectRatio)
          }
        >
          {IMAGE_ASPECT_RATIO_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        {aspectError ? <p className="admin-field-error">{aspectError}</p> : null}
      </div>

      <fieldset className="display-fit-fieldset">
        <legend className="caption">Image Fit</legend>
        <div className="display-fit-options">
          {IMAGE_FIT_MODE_OPTIONS.map((opt) => {
            const selected = fit === opt.value;
            return (
              <label
                key={opt.value}
                className={`display-fit-option${selected ? " is-selected" : ""}`}
              >
                <input
                  type="radio"
                  name={`${idPrefix}-fit`}
                  value={opt.value}
                  checked={selected}
                  onChange={() => onFitChange(opt.value)}
                />
                <span className="display-fit-copy">
                  <span className="display-fit-title">{opt.label}</span>
                  <span className="caption">{opt.description}</span>
                </span>
              </label>
            );
          })}
        </div>
        {fitError ? <p className="admin-field-error">{fitError}</p> : null}
      </fieldset>

      <div className="display-preview-wrap">
        <span className="caption">Live Preview</span>
        <div className="display-preview-card">
          <div
            className="display-preview-media"
            data-ratio={aspectRatio}
            data-has-image={previewImageUrl ? "true" : "false"}
            style={cssRatio ? { aspectRatio: cssRatio } : undefined}
          >
            {previewImageUrl ? (
              <StoreImage
                src={previewImageUrl}
                alt={`${title} preview`}
                sizes="320px"
                fit={fit}
                autoAspect={isAuto}
              />
            ) : (
              <div className="display-preview-placeholder" aria-hidden="true">
                <ImageIcon size={22} strokeWidth={1.5} />
                <span>
                  {aspectRatio === "auto" ? "Auto ratio" : aspectRatio} ·{" "}
                  {fit === "contain" ? "Fit" : "Fill"}
                </span>
              </div>
            )}
          </div>
          <div className="display-preview-info">
            <span className="display-preview-title">{previewTitle}</span>
            <span className="caption">{previewMeta}</span>
          </div>
        </div>
        {!previewImageUrl ? (
          <p className="caption flush-bottom">{emptyHint}</p>
        ) : null}
      </div>
    </div>
  );
}
