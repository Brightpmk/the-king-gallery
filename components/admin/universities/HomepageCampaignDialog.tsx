"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ImageIcon, Monitor, Smartphone, Trash2, Upload, X } from "lucide-react";
import { StoreImage } from "@/components/StoreImage";
import {
  IMAGE_ASPECT_RATIO_OPTIONS,
  IMAGE_FIT_MODE_OPTIONS,
  getCssAspectRatio,
  type ImageAspectRatio,
  type ImageFitMode,
  type University
} from "@/lib/domain/catalog";
import { optimizeAdminImageForUpload } from "@/lib/media/client-image-optimizer";
import type { AdminUniversityRecord } from "@/lib/server/supabase/university-admin-repository";
import { formatEditorialTitle } from "@/lib/storefront/color-swatch";

type HomepageCampaignDialogProps = {
  university: AdminUniversityRecord;
  onClose: () => void;
  onSaved: (message: string, saved?: University) => void | Promise<void>;
};

export function HomepageCampaignDialog({
  university,
  onClose,
  onSaved
}: HomepageCampaignDialogProps) {
  const initial = university.homepageCampaign;

  const [enabled, setEnabled] = useState(initial.enabled);
  const [featuredCollectionId, setFeaturedCollectionId] = useState(
    initial.featuredCollectionId ?? ""
  );
  const [desktopImageUrl, setDesktopImageUrl] = useState<string | null>(
    initial.imageUrl
  );
  const [mobileImageUrl, setMobileImageUrl] = useState<string | null>(
    initial.mobileImageUrl
  );
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>(
    initial.imageAspectRatio
  );
  const [fit, setFit] = useState<ImageFitMode>(initial.imageFit);
  const [headline, setHeadline] = useState(initial.headline ?? "");
  const [subtitle, setSubtitle] = useState(initial.subtitle ?? "");
  const [description, setDescription] = useState(initial.description ?? "");
  const [ctaLabel, setCtaLabel] = useState(initial.ctaLabel ?? "");

  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">(
    "desktop"
  );
  const [uploadingSlot, setUploadingSlot] = useState<
    "desktop" | "mobile" | null
  >(null);
  const [mediaNotice, setMediaNotice] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const desktopInputRef = useRef<HTMLInputElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting && !uploadingSlot) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting, uploadingSlot]);

  const selectedCollection =
    (featuredCollectionId
      ? university.collections.find((c) => c.id === featuredCollectionId)
      : null) ??
    university.collections.find((c) => c.active && c.coverImageUrl) ??
    university.collections.find((c) => c.active) ??
    university.collections[0] ??
    null;

  const fallbackCoverUrl = selectedCollection?.coverImageUrl ?? null;
  const resolvedDesktopImage = desktopImageUrl ?? fallbackCoverUrl;
  const resolvedMobileImage =
    mobileImageUrl ?? desktopImageUrl ?? fallbackCoverUrl;
  const previewImageUrl =
    previewMode === "mobile" ? resolvedMobileImage : resolvedDesktopImage;

  const defaultHeadline = `${formatEditorialTitle(university.nameEn)} Edition`;
  const defaultSubtitle = `${university.nameTh}${
    selectedCollection ? ` — ${selectedCollection.name}` : ""
  }`;
  const defaultDescription =
    "เสื้อเจอร์ซีย์พรีออเดอร์ประจำมหาวิทยาลัย สั่งทำพร้อมบริการสกรีนชื่อและหมายเลขรายตัว";
  const defaultCta = "เลือกชมคอลเลกชัน";

  const cssRatio = getCssAspectRatio(aspectRatio);
  const isAutoRatio = aspectRatio === "auto";

  async function handleUploadMedia(
    slot: "desktop" | "mobile",
    event: ChangeEvent<HTMLInputElement>
  ) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!selected) return;

    setUploadingSlot(slot);
    setMediaError("");
    setMediaNotice("");

    try {
      const optimized = await optimizeAdminImageForUpload(selected);
      if (!optimized.ok) {
        setMediaError(optimized.message);
        return;
      }

      const formData = new FormData();
      formData.append("slot", slot);
      formData.append("file", optimized.file);

      const response = await fetch(
        `/api/admin/universities/${university.id}/campaign-media`,
        {
          method: "POST",
          body: formData
        }
      );

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        university?: University;
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.university) {
        setMediaError(
          payload.message || "Unable to upload homepage campaign image."
        );
        return;
      }

      setDesktopImageUrl(payload.university.homepageCampaign.imageUrl);
      setMobileImageUrl(payload.university.homepageCampaign.mobileImageUrl);
      const label =
        slot === "desktop" ? "desktop campaign image" : "mobile campaign image";
      setMediaNotice(`Updated ${label}.`);
      await onSaved(
        `Updated ${label} for "${university.nameEn}".`,
        payload.university
      );
    } catch {
      setMediaError("Network error while uploading campaign image.");
    } finally {
      setUploadingSlot(null);
    }
  }

  async function handleRemoveMedia(slot: "desktop" | "mobile") {
    setUploadingSlot(slot);
    setMediaError("");
    setMediaNotice("");

    try {
      const response = await fetch(
        `/api/admin/universities/${university.id}/campaign-media?slot=${slot}`,
        { method: "DELETE" }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        university?: University;
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.university) {
        setMediaError(
          payload.message || "Unable to remove homepage campaign image."
        );
        return;
      }

      setDesktopImageUrl(payload.university.homepageCampaign.imageUrl);
      setMobileImageUrl(payload.university.homepageCampaign.mobileImageUrl);
      const label =
        slot === "desktop" ? "desktop campaign image" : "mobile campaign image";
      setMediaNotice(`Removed ${label}.`);
      await onSaved(
        `Removed ${label} for "${university.nameEn}".`,
        payload.university
      );
    } catch {
      setMediaError("Network error while removing campaign image.");
    } finally {
      setUploadingSlot(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError("");

    try {
      const response = await fetch(`/api/admin/universities/${university.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          homepageCampaign: {
            enabled,
            featuredCollectionId: featuredCollectionId || null,
            imageAspectRatio: aspectRatio,
            imageFit: fit,
            headline: headline.trim() || null,
            subtitle: subtitle.trim() || null,
            description: description.trim() || null,
            ctaLabel: ctaLabel.trim() || null
          }
        })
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
        setFormError(
          payload.message || "Unable to save Homepage Campaign settings."
        );
        return;
      }

      await onSaved(
        `Updated Homepage Campaign for "${university.nameEn}".`,
        payload.university
      );
      onClose();
    } catch {
      setFormError("Network error while saving Homepage Campaign settings.");
    } finally {
      setSubmitting(false);
    }
  }

  const isBusy = submitting || uploadingSlot !== null;

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campaign-dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isBusy) {
          onClose();
        }
      }}
    >
      <div className="admin-modal admin-modal-xl">
        <div className="admin-modal-head">
          <div>
            <p className="eyebrow">
              {university.nameEn} · {university.nameTh}
            </p>
            <h2 id="campaign-dialog-title">Homepage Campaign</h2>
          </div>
          <button
            type="button"
            className="admin-btn admin-btn-ghost admin-btn-icon"
            aria-label="Close dialog"
            onClick={onClose}
            disabled={isBusy}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form className="admin-login-form" onSubmit={handleSubmit}>
          <div className="admin-form-grid-2">
            <div className="admin-field">
              <span className="admin-label">Campaign Visibility</span>
              <label className="admin-checkbox-row">
                <input
                  type="checkbox"
                  className="admin-checkbox"
                  checked={enabled}
                  onChange={(event) => setEnabled(event.target.checked)}
                />
                <span className="body-sm">
                  Show Homepage Campaign Hero for {university.nameEn}
                </span>
              </label>
              <p className="caption flush-bottom">
                When unchecked, shoppers go directly to the collection product
                grid after selecting this campus.
              </p>
            </div>

            <div className="admin-field">
              <label htmlFor="camp-featured-col" className="admin-label">
                Featured Collection
              </label>
              <select
                id="camp-featured-col"
                className="admin-input"
                value={featuredCollectionId}
                onChange={(event) =>
                  setFeaturedCollectionId(event.target.value)
                }
              >
                <option value="">Auto — first open collection</option>
                {university.collections.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.name} ({col.active ? "Open" : "Closed"})
                  </option>
                ))}
              </select>
              <p className="caption flush-bottom">
                Controls the featured pricing, colorway count, fallback artwork,
                and secondary collection link.
              </p>
              {fieldErrors["homepageCampaign.featuredCollectionId"] ? (
                <p className="admin-field-error">
                  {fieldErrors["homepageCampaign.featuredCollectionId"]}
                </p>
              ) : null}
            </div>
          </div>

          {/* Campaign Media Upload Slots (Independent of Collection Cover) */}
          <div className="admin-field">
            <span className="admin-label">Campaign Photography (Optional)</span>
            <p className="caption flush-bottom">
              Upload fashion or model campaign imagery independent of the
              collection cover. Leave empty to fall back automatically to the
              featured collection cover. Images are optimized to WebP and
              cleaned up safely when replaced.
            </p>

            <div className="uni-artwork-grid">
              {/* Desktop / Primary Campaign Image */}
              <div className="uni-artwork-slot">
                <div className="uni-title-row">
                  <span className="admin-label">Desktop / Primary Image</span>
                  <span className="caption">Auto-optimized WebP</span>
                </div>
                <div className="uni-artwork-preview" data-slot="cover">
                  {desktopImageUrl ? (
                    <Image
                      src={desktopImageUrl}
                      alt={`${university.nameEn} desktop campaign`}
                      fill
                      sizes="(max-width: 640px) 100vw, 440px"
                      unoptimized
                      data-media-preserve="true"
                    />
                  ) : (
                    <div className="uni-artwork-empty">
                      <ImageIcon size={20} strokeWidth={1.5} aria-hidden="true" />
                      <span>Using featured collection cover</span>
                    </div>
                  )}
                </div>
                <input
                  ref={desktopInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  aria-label="Upload desktop campaign image"
                  disabled={isBusy}
                  onChange={(e) => handleUploadMedia("desktop", e)}
                />
                <div className="uni-artwork-controls">
                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    disabled={isBusy}
                    onClick={() => desktopInputRef.current?.click()}
                  >
                    <Upload size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {uploadingSlot === "desktop"
                        ? "Uploading…"
                        : desktopImageUrl
                          ? "Replace"
                          : "Upload"}
                    </span>
                  </button>
                  {desktopImageUrl ? (
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-danger"
                      disabled={isBusy}
                      onClick={() => handleRemoveMedia("desktop")}
                    >
                      <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Mobile-Specific Campaign Image */}
              <div className="uni-artwork-slot">
                <div className="uni-title-row">
                  <span className="admin-label">Mobile Image (Optional)</span>
                  <span className="caption">Falls back to desktop image</span>
                </div>
                <div className="uni-artwork-preview" data-slot="cover">
                  {mobileImageUrl ? (
                    <Image
                      src={mobileImageUrl}
                      alt={`${university.nameEn} mobile campaign`}
                      fill
                      sizes="(max-width: 640px) 100vw, 440px"
                      unoptimized
                      data-media-preserve="true"
                    />
                  ) : (
                    <div className="uni-artwork-empty">
                      <Smartphone size={20} strokeWidth={1.5} aria-hidden="true" />
                      <span>Inherits desktop / collection image</span>
                    </div>
                  )}
                </div>
                <input
                  ref={mobileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  aria-label="Upload mobile campaign image"
                  disabled={isBusy}
                  onChange={(e) => handleUploadMedia("mobile", e)}
                />
                <div className="uni-artwork-controls">
                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    disabled={isBusy}
                    onClick={() => mobileInputRef.current?.click()}
                  >
                    <Upload size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {uploadingSlot === "mobile"
                        ? "Uploading…"
                        : mobileImageUrl
                          ? "Replace"
                          : "Upload"}
                    </span>
                  </button>
                  {mobileImageUrl ? (
                    <button
                      type="button"
                      className="admin-btn admin-btn-sm admin-btn-danger"
                      disabled={isBusy}
                      onClick={() => handleRemoveMedia("mobile")}
                    >
                      <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            {mediaNotice ? (
              <p className="caption" style={{ color: "var(--ok, #195937)" }}>
                {mediaNotice}
              </p>
            ) : null}
            {mediaError ? (
              <p className="admin-field-error" role="alert">
                {mediaError}
              </p>
            ) : null}
          </div>

          {/* Framing & Copy Fields */}
          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="camp-aspect" className="admin-label">
                Campaign Image Aspect Ratio
              </label>
              <select
                id="camp-aspect"
                className="admin-input"
                value={aspectRatio}
                onChange={(event) =>
                  setAspectRatio(event.target.value as ImageAspectRatio)
                }
              >
                {IMAGE_ASPECT_RATIO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <span className="admin-label">Campaign Image Fit</span>
              <div className="display-fit-toggle" role="radiogroup">
                {IMAGE_FIT_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={fit === opt.value}
                    className="display-fit-option"
                    data-active={fit === opt.value ? "true" : "false"}
                    onClick={() => setFit(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="camp-headline" className="admin-label">
                Headline (Optional)
              </label>
              <input
                id="camp-headline"
                type="text"
                className="admin-input"
                maxLength={120}
                placeholder={defaultHeadline}
                value={headline}
                onChange={(event) => setHeadline(event.target.value)}
              />
              {fieldErrors["homepageCampaign.headline"] ? (
                <p className="admin-field-error">
                  {fieldErrors["homepageCampaign.headline"]}
                </p>
              ) : null}
            </div>

            <div className="admin-field">
              <label htmlFor="camp-subtitle" className="admin-label">
                Subtitle (Optional)
              </label>
              <input
                id="camp-subtitle"
                type="text"
                className="admin-input"
                maxLength={180}
                placeholder={defaultSubtitle}
                value={subtitle}
                onChange={(event) => setSubtitle(event.target.value)}
              />
              {fieldErrors["homepageCampaign.subtitle"] ? (
                <p className="admin-field-error">
                  {fieldErrors["homepageCampaign.subtitle"]}
                </p>
              ) : null}
            </div>
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="camp-desc" className="admin-label">
                Description (Optional)
              </label>
              <textarea
                id="camp-desc"
                className="admin-textarea"
                rows={2}
                maxLength={500}
                placeholder={defaultDescription}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
              {fieldErrors["homepageCampaign.description"] ? (
                <p className="admin-field-error">
                  {fieldErrors["homepageCampaign.description"]}
                </p>
              ) : null}
            </div>

            <div className="admin-field">
              <label htmlFor="camp-cta" className="admin-label">
                Primary CTA Label (Optional)
              </label>
              <input
                id="camp-cta"
                type="text"
                className="admin-input"
                maxLength={60}
                placeholder={defaultCta}
                value={ctaLabel}
                onChange={(event) => setCtaLabel(event.target.value)}
              />
              <p className="caption flush-bottom">
                Leave any text field blank to use the default storefront copy.
              </p>
              {fieldErrors["homepageCampaign.ctaLabel"] ? (
                <p className="admin-field-error">
                  {fieldErrors["homepageCampaign.ctaLabel"]}
                </p>
              ) : null}
            </div>
          </div>

          {/* Live Preview */}
          <div className="sg-preview-card">
            <div className="sg-preview-head">
              <div>
                <span className="admin-label">Live Homepage Hero Preview</span>
                <p className="caption flush-bottom">
                  {enabled
                    ? `Previewing ${previewMode} framing (${aspectRatio} · ${fit}).`
                    : "Campaign hero is currently hidden on the homepage."}
                </p>
              </div>
              <div className="display-fit-toggle">
                <button
                  type="button"
                  className="display-fit-option"
                  data-active={previewMode === "desktop" ? "true" : "false"}
                  onClick={() => setPreviewMode("desktop")}
                >
                  <Monitor size={13} strokeWidth={1.75} aria-hidden="true" />{" "}
                  Desktop
                </button>
                <button
                  type="button"
                  className="display-fit-option"
                  data-active={previewMode === "mobile" ? "true" : "false"}
                  onClick={() => setPreviewMode("mobile")}
                >
                  <Smartphone size={13} strokeWidth={1.75} aria-hidden="true" />{" "}
                  Mobile
                </button>
              </div>
            </div>

            {enabled ? (
              <div
                className={`camp-preview-stage${
                  previewMode === "mobile" ? " is-mobile" : ""
                }`}
              >
                <div className="camp-preview-copy">
                  <h3 className="camp-preview-title">
                    {headline.trim() || defaultHeadline}
                  </h3>
                  <p className="camp-preview-sub">
                    {subtitle.trim() || defaultSubtitle}
                  </p>
                  {previewMode === "desktop" ? (
                    <p className="camp-preview-desc">
                      {description.trim() || defaultDescription}
                    </p>
                  ) : null}
                  <span className="camp-preview-cta">
                    {ctaLabel.trim() || defaultCta}
                  </span>
                </div>
                <div
                  className="camp-preview-media"
                  data-ratio={aspectRatio}
                  style={cssRatio ? { aspectRatio: cssRatio } : undefined}
                >
                  {previewImageUrl ? (
                    <StoreImage
                      src={previewImageUrl}
                      alt="Campaign preview"
                      sizes="260px"
                      fit={fit}
                      autoAspect={isAutoRatio}
                    />
                  ) : (
                    <div className="display-preview-placeholder">
                      <ImageIcon size={20} strokeWidth={1.5} aria-hidden="true" />
                      <span>No Image</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="caption flush-bottom">
                Hidden — shoppers will see the Campus Edition tabs followed
                directly by the collection product grids.
              </p>
            )}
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
              disabled={isBusy}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="admin-btn admin-btn-primary"
              disabled={isBusy}
            >
              {submitting ? "Saving…" : "Save Campaign"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
