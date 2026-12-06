"use client";

import { useState, type FormEvent } from "react";
import { RotateCcw, Save, X } from "lucide-react";
import { PaymentQrControl } from "@/components/admin/settings/PaymentQrControl";
import type { StoreSettings } from "@/lib/domain/catalog";
import { calculateShippingFeeThb } from "@/lib/domain/pricing";
import { JERSEY_SIZES, type JerseySize } from "@/lib/domain/sizes";

type StoreSettingsFormProps = {
  initialSettings: StoreSettings;
};

function toSurchargeInputs(
  surcharges: StoreSettings["defaultSizeSurchargesThb"]
): Record<JerseySize, string> {
  return Object.fromEntries(
    JERSEY_SIZES.map((size) => [size, String(surcharges[size] ?? 0)])
  ) as Record<JerseySize, string>;
}

function safePreviewInt(raw: string, fallback: number): number {
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    return fallback;
  }
  return parsed;
}

export function StoreSettingsForm({ initialSettings }: StoreSettingsFormProps) {
  const [settings, setSettings] = useState<StoreSettings>(initialSettings);

  // Global defaults
  const [defaultBasePrice, setDefaultBasePrice] = useState(
    initialSettings.defaultBasePriceThb !== null
      ? String(initialSettings.defaultBasePriceThb)
      : ""
  );
  const [defaultSurcharges, setDefaultSurcharges] = useState<
    Record<JerseySize, string>
  >(() => toSurchargeInputs(initialSettings.defaultSizeSurchargesThb));

  // Shipping settings
  const [shippingFirst, setShippingFirst] = useState(
    String(initialSettings.shippingRates.firstItemThb)
  );
  const [shippingAdditional, setShippingAdditional] = useState(
    String(initialSettings.shippingRates.additionalItemThb)
  );

  // Quantity discount
  const [discountEnabled, setDiscountEnabled] = useState(
    initialSettings.quantityDiscount.enabled
  );
  const [discountMinQty, setDiscountMinQty] = useState(
    String(initialSettings.quantityDiscount.minQuantity)
  );
  const [discountAmount, setDiscountAmount] = useState(
    String(initialSettings.quantityDiscount.fixedDiscountThb)
  );

  // Order quantity limit
  const [unlimitedOrderQty, setUnlimitedOrderQty] = useState(
    initialSettings.maxOrderQuantity === null
  );
  const [maxOrderQuantity, setMaxOrderQuantity] = useState(
    initialSettings.maxOrderQuantity !== null
      ? String(initialSettings.maxOrderQuantity)
      : "20"
  );

  // Payment merchant info
  const [paymentPayeeName, setPaymentPayeeName] = useState(
    initialSettings.paymentPayeeName ?? ""
  );
  const [paymentAccountLabel, setPaymentAccountLabel] = useState(
    initialSettings.paymentAccountLabel ?? ""
  );
  const [paymentInstructions, setPaymentInstructions] = useState(
    initialSettings.paymentInstructions ?? ""
  );

  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{
    tone: "ok" | "bad";
    text: string;
  } | null>(null);

  const previewShippingRates = {
    firstItemThb: safePreviewInt(
      shippingFirst,
      settings.shippingRates.firstItemThb
    ),
    additionalItemThb: safePreviewInt(
      shippingAdditional,
      settings.shippingRates.additionalItemThb
    )
  };

  function resetSurchargesToZero() {
    setDefaultSurcharges(
      Object.fromEntries(JERSEY_SIZES.map((size) => [size, "0"])) as Record<
        JerseySize,
        string
      >
    );
  }

  function syncFormFromSettings(next: StoreSettings) {
    setSettings(next);
    setDefaultBasePrice(
      next.defaultBasePriceThb !== null ? String(next.defaultBasePriceThb) : ""
    );
    setDefaultSurcharges(toSurchargeInputs(next.defaultSizeSurchargesThb));
    setShippingFirst(String(next.shippingRates.firstItemThb));
    setShippingAdditional(String(next.shippingRates.additionalItemThb));
    setDiscountEnabled(next.quantityDiscount.enabled);
    setDiscountMinQty(String(next.quantityDiscount.minQuantity));
    setDiscountAmount(String(next.quantityDiscount.fixedDiscountThb));
    setUnlimitedOrderQty(next.maxOrderQuantity === null);
    if (next.maxOrderQuantity !== null) {
      setMaxOrderQuantity(String(next.maxOrderQuantity));
    }
    setPaymentPayeeName(next.paymentPayeeName ?? "");
    setPaymentAccountLabel(next.paymentAccountLabel ?? "");
    setPaymentInstructions(next.paymentInstructions ?? "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFieldErrors({});
    setNotice(null);

    const surchargeNumbers = Object.fromEntries(
      JERSEY_SIZES.map((size) => [
        size,
        defaultSurcharges[size].trim() === ""
          ? 0
          : Number(defaultSurcharges[size])
      ])
    );

    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultBasePriceThb:
            defaultBasePrice.trim() === "" ? null : Number(defaultBasePrice),
          defaultSizeSurchargesThb: surchargeNumbers,
          shippingFirstItemThb: Number(shippingFirst),
          shippingAdditionalItemThb: Number(shippingAdditional),
          quantityDiscountEnabled: discountEnabled,
          quantityDiscountMinQty: Number(discountMinQty),
          quantityDiscountAmountThb: Number(discountAmount),
          maxOrderQuantity: unlimitedOrderQty ? null : Number(maxOrderQuantity),
          paymentPayeeName: paymentPayeeName.trim() || null,
          paymentAccountLabel: paymentAccountLabel.trim() || null,
          paymentInstructions: paymentInstructions.trim() || null
        })
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        settings?: StoreSettings;
        message?: string;
        fieldErrors?: Record<string, string>;
      };

      if (!response.ok || !payload.ok || !payload.settings) {
        if (payload.fieldErrors) {
          setFieldErrors(payload.fieldErrors);
        }
        setNotice({
          tone: "bad",
          text: payload.message || "Unable to save store settings."
        });
        return;
      }

      syncFormFromSettings(payload.settings);
      setNotice({
        tone: "ok",
        text: `Saved store settings (version #${payload.settings.settingsVersion}).`
      });
    } catch {
      setNotice({
        tone: "bad",
        text: "Network error while saving store settings."
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="settings-stack" onSubmit={handleSubmit} noValidate>
      {notice ? (
        <div
          className={`admin-alert ${
            notice.tone === "ok" ? "admin-alert-ok" : "admin-alert-bad"
          }`}
          role={notice.tone === "bad" ? "alert" : "status"}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="admin-btn admin-btn-ghost admin-btn-icon"
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            <X size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* 1. Global Catalog Defaults */}
      <section className="admin-card settings-section" aria-labelledby="settings-defaults-heading">
        <div className="settings-section-head">
          <div>
            <p className="eyebrow">Catalog Prefills</p>
            <h3 id="settings-defaults-heading" className="settings-section-title">
              Global Pricing Defaults
            </h3>
            <p className="body-sm flush-bottom">
              Prefilled automatically when creating new collections. Changing
              these defaults never silently reprices existing collections or
              products.
            </p>
          </div>
          <span className="admin-badge admin-badge-muted">
            Version #{settings.settingsVersion}
          </span>
        </div>

        <div className="admin-form-grid-2">
          <div className="admin-field">
            <label htmlFor="settings-default-price" className="admin-label">
              Default Product Base Price (THB, optional)
            </label>
            <input
              id="settings-default-price"
              type="number"
              min={1}
              max={100000}
              step={1}
              className="admin-input"
              placeholder="Leave empty to require explicit price per collection"
              value={defaultBasePrice}
              onChange={(event) => setDefaultBasePrice(event.target.value)}
            />
            <span className="caption">
              Leave blank if collections vary widely and should always ask for a
              starting base price.
            </span>
            {fieldErrors.defaultBasePriceThb ? (
              <span className="admin-field-error">
                {fieldErrors.defaultBasePriceThb}
              </span>
            ) : null}
          </div>
        </div>

        <div className="admin-field">
          <div className="uni-title-row">
            <span className="admin-label">
              Default Size Surcharges — XS to 10XL (THB)
            </span>
            <button
              type="button"
              className="admin-btn admin-btn-sm admin-btn-ghost"
              onClick={resetSurchargesToZero}
              disabled={saving}
            >
              <RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" />
              <span>Reset all to ฿0</span>
            </button>
          </div>
          <span className="caption">
            Applied as starting values for new collections. Every size can be
            overridden per collection.
          </span>

          <div className="surcharge-grid">
            {JERSEY_SIZES.map((size) => (
              <label key={size} className="surcharge-cell">
                <span className="caption">{size}</span>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  step={1}
                  className="admin-input admin-input-compact"
                  value={defaultSurcharges[size]}
                  onChange={(event) =>
                    setDefaultSurcharges((prev) => ({
                      ...prev,
                      [size]: event.target.value
                    }))
                  }
                  aria-label={`Default surcharge for size ${size} in THB`}
                />
                {fieldErrors[`surcharge.${size}`] ? (
                  <span className="admin-field-error">
                    {fieldErrors[`surcharge.${size}`]}
                  </span>
                ) : null}
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Shipping Settings */}
      <section className="admin-card settings-section" aria-labelledby="settings-shipping-heading">
        <div className="settings-section-head">
          <div>
            <p className="eyebrow">Fulfillment Pricing</p>
            <h3 id="settings-shipping-heading" className="settings-section-title">
              Shipping Rates
            </h3>
            <p className="body-sm flush-bottom">
              Applied to shipped orders only. Campus pickup orders are always
              ฿0.
            </p>
          </div>
        </div>

        <div className="admin-form-grid-2">
          <div className="admin-field">
            <label htmlFor="settings-ship-first" className="admin-label">
              First Jersey Shipping Fee (THB)
            </label>
            <input
              id="settings-ship-first"
              type="number"
              min={0}
              max={100000}
              step={1}
              required
              className="admin-input"
              value={shippingFirst}
              onChange={(event) => setShippingFirst(event.target.value)}
            />
            {fieldErrors.shippingFirstItemThb ? (
              <span className="admin-field-error">
                {fieldErrors.shippingFirstItemThb}
              </span>
            ) : null}
          </div>

          <div className="admin-field">
            <label htmlFor="settings-ship-additional" className="admin-label">
              Each Additional Jersey Fee (THB)
            </label>
            <input
              id="settings-ship-additional"
              type="number"
              min={0}
              max={100000}
              step={1}
              required
              className="admin-input"
              value={shippingAdditional}
              onChange={(event) => setShippingAdditional(event.target.value)}
            />
            {fieldErrors.shippingAdditionalItemThb ? (
              <span className="admin-field-error">
                {fieldErrors.shippingAdditionalItemThb}
              </span>
            ) : null}
          </div>
        </div>

        <div className="settings-preview-strip" aria-live="polite">
          <span>
            1 jersey:{" "}
            <strong>
              ฿{calculateShippingFeeThb(1, "shipping", previewShippingRates)}
            </strong>
          </span>
          <span>
            2 jerseys:{" "}
            <strong>
              ฿{calculateShippingFeeThb(2, "shipping", previewShippingRates)}
            </strong>
          </span>
          <span>
            3 jerseys:{" "}
            <strong>
              ฿{calculateShippingFeeThb(3, "shipping", previewShippingRates)}
            </strong>
          </span>
          <span>
            Pickup: <strong>฿0</strong>
          </span>
        </div>
      </section>

      {/* 3. Quantity Discount & Order Limit */}
      <div className="admin-form-grid-2">
        <section className="admin-card settings-section" aria-labelledby="settings-discount-heading">
          <div className="settings-section-head">
            <div>
              <p className="eyebrow">Promotions</p>
              <h3 id="settings-discount-heading" className="settings-section-title">
                Quantity Discount
              </h3>
              <p className="body-sm flush-bottom">
                Optional fixed THB discount when an order reaches a minimum
                jersey count.
              </p>
            </div>
            <span
              className={`admin-badge ${
                discountEnabled ? "admin-badge-ok" : "admin-badge-muted"
              }`}
            >
              {discountEnabled ? "Enabled" : "Disabled"}
            </span>
          </div>

          <label className="admin-checkbox-row">
            <input
              type="checkbox"
              checked={discountEnabled}
              onChange={(event) => setDiscountEnabled(event.target.checked)}
            />
            <span>Enable quantity discount at checkout</span>
          </label>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="settings-discount-min" className="admin-label">
                Minimum Jerseys
              </label>
              <input
                id="settings-discount-min"
                type="number"
                min={1}
                max={10000}
                step={1}
                required
                className="admin-input"
                value={discountMinQty}
                onChange={(event) => setDiscountMinQty(event.target.value)}
              />
              {fieldErrors.quantityDiscountMinQty ? (
                <span className="admin-field-error">
                  {fieldErrors.quantityDiscountMinQty}
                </span>
              ) : null}
            </div>

            <div className="admin-field">
              <label htmlFor="settings-discount-amount" className="admin-label">
                Fixed Discount (THB)
              </label>
              <input
                id="settings-discount-amount"
                type="number"
                min={0}
                max={100000}
                step={1}
                required
                className="admin-input"
                value={discountAmount}
                onChange={(event) => setDiscountAmount(event.target.value)}
              />
              {fieldErrors.quantityDiscountAmountThb ? (
                <span className="admin-field-error">
                  {fieldErrors.quantityDiscountAmountThb}
                </span>
              ) : null}
            </div>
          </div>

          <p className="caption flush-bottom">
            {discountEnabled
              ? `Orders with ${Math.max(1, safePreviewInt(discountMinQty, 2))}+ jerseys receive ฿${safePreviewInt(discountAmount, 0)} off merchandise subtotal (capped at subtotal).`
              : "Currently disabled. No quantity discount is applied to new orders."}
          </p>
        </section>

        <section className="admin-card settings-section" aria-labelledby="settings-limit-heading">
          <div className="settings-section-head">
            <div>
              <p className="eyebrow">Order Policy</p>
              <h3 id="settings-limit-heading" className="settings-section-title">
                Order Quantity Limit
              </h3>
              <p className="body-sm flush-bottom">
                Unlimited by default at the business level. Enable a cap only if
                you want to restrict jerseys per single order.
              </p>
            </div>
            <span
              className={`admin-badge ${
                unlimitedOrderQty ? "admin-badge-muted" : "admin-badge-ok"
              }`}
            >
              {unlimitedOrderQty ? "Unlimited" : `Max ${maxOrderQuantity}`}
            </span>
          </div>

          <label className="admin-checkbox-row">
            <input
              type="checkbox"
              checked={unlimitedOrderQty}
              onChange={(event) => setUnlimitedOrderQty(event.target.checked)}
            />
            <span>Unlimited jerseys per order (recommended default)</span>
          </label>

          <div className="admin-field">
            <label htmlFor="settings-max-qty" className="admin-label">
              Maximum Jerseys Per Order
            </label>
            <input
              id="settings-max-qty"
              type="number"
              min={1}
              max={10000}
              step={1}
              className="admin-input"
              disabled={unlimitedOrderQty}
              value={unlimitedOrderQty ? "" : maxOrderQuantity}
              placeholder="Unlimited"
              onChange={(event) => setMaxOrderQuantity(event.target.value)}
            />
            {fieldErrors.maxOrderQuantity ? (
              <span className="admin-field-error">
                {fieldErrors.maxOrderQuantity}
              </span>
            ) : null}
          </div>
        </section>
      </div>

      {/* 4. Payment Settings & QR */}
      <section className="admin-card settings-section" aria-labelledby="settings-payment-heading">
        <div className="settings-section-head">
          <div>
            <p className="eyebrow">Checkout Payment</p>
            <h3 id="settings-payment-heading" className="settings-section-title">
              Payment QR &amp; Merchant Details
            </h3>
            <p className="body-sm flush-bottom">
              Shown to customers at checkout alongside their authoritative order
              total before uploading a payment slip.
            </p>
          </div>
        </div>

        <div className="settings-payment-grid">
          <div className="admin-form-stack">
            <div className="admin-field">
              <label htmlFor="settings-payee-name" className="admin-label">
                Payee / Account Holder Name
              </label>
              <input
                id="settings-payee-name"
                type="text"
                maxLength={120}
                className="admin-input"
                placeholder="e.g. The King-Gallery Co., Ltd."
                value={paymentPayeeName}
                onChange={(event) => setPaymentPayeeName(event.target.value)}
              />
              {fieldErrors.paymentPayeeName ? (
                <span className="admin-field-error">
                  {fieldErrors.paymentPayeeName}
                </span>
              ) : null}
            </div>

            <div className="admin-field">
              <label htmlFor="settings-account-label" className="admin-label">
                Bank / PromptPay Account Label
              </label>
              <input
                id="settings-account-label"
                type="text"
                maxLength={120}
                className="admin-input"
                placeholder="e.g. Kasikornbank 123-4-56789-0 (PromptPay)"
                value={paymentAccountLabel}
                onChange={(event) => setPaymentAccountLabel(event.target.value)}
              />
              {fieldErrors.paymentAccountLabel ? (
                <span className="admin-field-error">
                  {fieldErrors.paymentAccountLabel}
                </span>
              ) : null}
            </div>

            <div className="admin-field">
              <label htmlFor="settings-payment-notes" className="admin-label">
                Customer Payment Instructions
              </label>
              <textarea
                id="settings-payment-notes"
                rows={4}
                maxLength={600}
                className="admin-textarea"
                placeholder="e.g. Transfer the exact total shown at checkout and upload your slip image to confirm your order."
                value={paymentInstructions}
                onChange={(event) => setPaymentInstructions(event.target.value)}
              />
              {fieldErrors.paymentInstructions ? (
                <span className="admin-field-error">
                  {fieldErrors.paymentInstructions}
                </span>
              ) : null}
            </div>
          </div>

          <PaymentQrControl
            currentUrl={settings.paymentQrImageUrl}
            disabled={saving}
            onUpdated={(nextSettings, message) => {
              setSettings(nextSettings);
              setNotice({ tone: "ok", text: message });
            }}
          />
        </div>
      </section>

      <div className="settings-save-bar">
        <span className="caption">
          Payment QR changes apply immediately. Click Save Settings to persist
          all form changes above.
        </span>
        <button
          type="submit"
          className="admin-btn admin-btn-primary"
          disabled={saving}
        >
          <Save size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{saving ? "Saving…" : "Save Store Settings"}</span>
        </button>
      </div>
    </form>
  );
}
