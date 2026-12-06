# The King-Gallery — Project Specification

Status: Phase 0 baseline (confirmed requirements and explicitly identified design defaults). This document defines what the product must do. ARCHITECTURE.md defines how; ROADMAP.md defines delivery order. AGENTS.md governs agent behavior. Do not silently change business requirements.

## 1. Product and scope

The King-Gallery is a Thai-first, mobile-first monochrome e-commerce site for university-specific, personalized jerseys sold by pre-order. Customers purchase as guests. Staff manage the catalog, payment verification, production exports and fulfillment. Tripleo.bkk is a read-only technical and storefront UI/UX reference, not a shared deployment or data source. The initial universities are Bangmod (KMUTT), Ladkrabang (KMITL), and North Bangkok (KMUTNB); administrators may add others. Actual merchandise, imagery, branding assets, bank QR, prices, size charts and pickup details are supplied by the owner. Do not invent production values.

## 2. Catalog

- Hierarchy: University → Collection → Product (one jersey design/color) → available sizes. Universities are dynamic, not enums hardcoded in application code.
- University: Thai/English names, unique slug, display order, active state (universities are text-only in both storefront and admin UI; legacy `logo_url`/`cover_image_url` columns remain in DB for backward compatibility without admin media controls). Collection: parent university, name, scoped slug, description, cover, display order, active state, closed visibility setting, default product price, size surcharges, size chart. Product: parent collection, stable ID, name, color, description, actual base price, enabled sizes, gallery, display order, active state.
- Supported sizes: XS, S, M, L, XL, 2XL through 10XL. Product selects a subset; size chart is collection-level.
- Pre-order only; no stock quantities, reservations or inventory management. Staff open/close ordering manually; no scheduled launches required.
- A product is purchasable only when it and both ancestors are active. Closed collections may be hidden or shown as Closed, at admin discretion; visible closed collections cannot be ordered. Inactive universities and products are hidden. Direct URLs and stale carts must not bypass these rules.
- Admin may deactivate/reactivate or permanently delete universities, collections and products. Permanent parent deletion cascades to catalog descendants, never historical order snapshots. Confirm destructive operations with a simple two-step confirmation flow that clearly identifies the entity, its cascading consequences, and affected counts (no typed slug/ID required). Media cleanup must not delete assets still referenced elsewhere.

## 3. Pricing, delivery and promotion

All monetary amounts are integer Thai baht; server is authoritative. No tax/discount complexity or currency conversion is required.

- Store settings provide default base price, per-size surcharge map and shipping rates. When creating a collection, copy defaults into its editable settings. When creating a product, prefill the collection default price; save the actual price on that product. Changing a default does not silently reprice existing products or collections. Admin can explicitly bulk-update existing product prices for a collection, with preview/confirmation.
- Each collection owns its per-size surcharge schedule; each size may have a different nonnegative amount, including zero. Editing a collection's active surcharge schedule affects future purchases in that collection; existing orders retain snapshots. Product unit price = actual base price + collection surcharge for chosen size. Personalization is included in price.
- Shipping: default first jersey 40 THB, each additional jersey 5 THB. Admin can edit the store-wide active rate in Settings; display configured values at checkout. For N >= 1, shipping = first rate + (N - 1) × additional rate. Pickup is free. Admin manages pickup points with university association, label, location/instructions and active state. Only active points belonging to the order's university are eligible. If none exist, shipping remains available.
- Simple optional quantity promotion: one store-wide enabled/disabled rule, minimum total jersey count and fixed THB discount per order. Count all collections in the order. Apply once, not per multiple of threshold; no stacking, coupons or complex campaign engine. Discount cannot exceed merchandise subtotal; shipping is not discounted. Default disabled. Example: 10 jerseys, 50 THB off. This is the proposed minimal interpretation of the requested promotion feature.
- Total = merchandise subtotal - discount + shipping fee. Display breakdown and freeze the applicable amounts and settings in the accepted order. Never accept client prices as authoritative. Requote if prices, eligibility or rates change before submission; require explicit review and reconcile any already-transferred payment with staff rather than silently accepting a different amount.

## 4. Cart and personalization

- Browse one university, switch among its collections, and either select size/quantity and add to the persistent cart directly from Tripleo-aligned collection shop product cards (with live dynamically calculated price and per-size surcharge markers) or open product detail pages to inspect full galleries/lightbox before adding. Jersey customization (printed name and number) remains strictly a separate step after the cart, never on product cards. Multiple collections within one university are allowed; cross-university cart is forbidden. Switching universities with a nonempty cart prompts confirmation before clearing it. Cancel preserves the cart.
- Cart groups identical product/size selections for compact display. Customers can change size/quantity or remove items. On checkout, expand quantities into stable individual jersey instances; show one name and number form per jersey, automatically generated from the cart. No separate Add/Duplicate buttons in personalization. Label each with collection, product/color, size and sequence; no product image required on this screen.
- Printed name and printed number are both required for every jersey. Name: English letters and digits, maximum 15 characters. Design default: ASCII spaces between words allowed, trimmed, no whitespace-only value; preserve casing unless owner directs otherwise. Number: unrestricted business format, stored as text, preserving leading zeros and punctuation; require nonblank text and reject control characters. No numeric conversion or arbitrary digit-only restriction. A technical text-length ceiling is required for safety (proposed 128 characters; confirm production constraints before launch).
- Preserve customization drafts through back navigation and refresh; use stable instance IDs so cart edits do not silently move personalization to another jersey. Remove only drafts for deliberately removed instances. No live mockup/jersey preview. Show real product images in catalog and a textual personalization summary in review.
- Admin may configure maximum jerseys per order; default Unlimited (no business cap). Enforce a separate documented server resource/request-size ceiling, not advertised as a commercial cap. Large orders must fail gracefully with clear contact guidance rather than partial submission.

## 5. Checkout

Guest flow: Cart → Jersey Customization → Customer & Delivery → Payment → Review → Success. Allow back navigation with state preserved. Provide clear progress, validation and Thai error text.

- Required full name and phone; optional Instagram. Shipping requires one combined address textarea; pickup requires an eligible pickup point and no address. Preserve phone leading zeros and normalize separately for search.
- Payment by merchant QR transfer, manually checked by staff. Admin uploads/replaces QR and configures payee display information. Require valid JPEG/PNG/WebP evidence plus transfer date and time, interpreted in Asia/Bangkok. Show exact payable total before transfer and on review. No automatic bank verification, gateway or customer login.
- Require all customization and contact/delivery/payment inputs before submit. Review shows every jersey's collection, design/color, size, name, number, price, shipping and discount. Smooth continuous progress animation (starting immediately on submit, easing toward 90–95% during processing, and reaching 100% only after confirmed server-side persistence) and clear recovery on failure; prevent accidental duplicate orders. Keep cart/draft on failure; clear after confirmed durable success only. Hide cart controls on success as appropriate. **Order Success (`/checkout/success`) is an explicit minimal fashion-brand exception to the Tripleo receipt layout:** it displays only an animated checkmark, `"ORDER placed."`, the Thai confirmation message, the closing thank-you note, and two primary actions (`Track Order` and `Continue Shopping`), omitting visible order ID, status cards, delivery info, jersey summaries, and price breakdown while preserving all persisted order data and tracking functionality.
- Persist order and individual jerseys atomically; each order item represents one physical jersey (quantity 1). Record immutable catalog and price snapshots so later deletion or edits cannot alter history.
- Persist only cart and personalization drafts locally; do not persist contact, address, slip or transfer details in localStorage. Drafts are device-local; clear on successful submission or confirmed cart reset.

## 6. Admin

Shared password login like Tripleo; one staff permission level. All operations require authenticated server authorization. Responsive light/dark themes with remembered preference. Admin menu: Dashboard, Universities, Collections, Products, Orders, Production, Sales Summary, Data, Settings.

| Area | Required behavior |
| --- | --- |
| Dashboard | Order/payment/fulfillment metrics and recent orders; clear revenue definitions. |
| Universities | Create/edit/activate/deactivate/delete (text-only: names, slug, active state, reorder; no logo/cover upload UI). |
| Collections | Create within university; edit settings, cover, visibility, size chart, pricing; duplicate settings/defaults/size chart only (no products); activate/deactivate/delete; reorder. |
| Products | Create from collection context with defaults prefilled; edit, duplicate into new record, manage available sizes and multiple images, cover/reorder, activate/deactivate/delete. Duplicate behavior must use safe media ownership (copy or reference-counted reuse). |
| Bulk catalog | Select products and update prices or active state; confirm affected count. Drag/drop ordering plus accessible keyboard/touch alternatives. |
| Orders | Search/filter/page; view details, private slip, transfer date/time; manage payment/fulfillment statuses, shipping carrier/tracking; bulk status update; cancel or permanently delete. Customer fields, personalization and financial snapshots are not editable. |
| Production | Dedicated filtered view and Excel export; one row per jersey, default verified/noncancelled orders. |
| Sales Summary | Reuse reporting pattern with university/collection/product/size/date/payment filters; preserve historical/deleted catalog reporting. |
| Data | Staff-only spreadsheet-style views and typed Excel workbook export for operational tables; explicitly state export scope and filters. |
| Settings | Global defaults, current shipping rates, university pickup points, QR/payee, optional quantity discount, optional order quantity cap. |

All settings changes must be validated. Collection/product duplicates start inactive as a safety default; IDs/slugs unique and independent. Catalog and settings mutations invalidate affected storefront caches. Admin navigation and full feature access must work on phones, tablets and desktop.

## 7. Order lifecycle and reporting

Payment status: pending, verified, review_required, rejected. Initial payment pending. Fulfillment status: new, in_production, ready_for_fulfillment, shipped (shipping only), ready_for_pickup (pickup only), completed, cancelled. Initial fulfillment new. Design default: only verified, noncancelled orders may progress into production or fulfillment; enforce delivery-compatible statuses server-side. Bulk actions validate every target, report affected/skipped rows and never silently update invalid targets. Cancel preserves history; permanent delete removes order and items atomically, then attempts private slip cleanup. Require explicit destructive confirmation. Do not implement refunds or production batches.

Production: filter by university, collection, product, order status and date; export matching verified, noncancelled jersey rows. Columns: Order ID, University, Collection, Product, Color, Size, Name, Number. No contact data, address or slip. Preserve literal text including leading zeros; prevent spreadsheet formula injection. No batch tracking or ERP workflow. Order-level statuses apply to the entire order, including multiple collections; no per-jersey fulfillment in v1. Staff should advance an order only when all relevant jerseys reach that stage.

Sales: default verified and noncancelled; rejected/cancelled excluded from valid sales, with clear filters. Use Bangkok dates. Show quantity and merchandise gross, discount, net merchandise revenue and shipping separately; never double-count order-level discount/shipping in per-item aggregation. If reporting net by product/collection is needed, use deterministic proportional allocation with integer rounding preserving totals; otherwise label grouped revenue gross. Data export may include sensitive contact information, so staff-only/no-store; omit raw slip storage refs and credentials.

## 8. Public tracking

Exact normalized full name OR phone, as chosen by owner; no account, email or LINE notification. Match all orders, newest first, with bounded pagination. Display order ID, date, university, collection, color/product, size, printed name/number, quantity, totals, payment and fulfillment status, shipping carrier/tracking when relevant. No customer contact fields, Instagram, address, staff notes, slip reference/URL or storage metadata. Use POST body, no-store, rate limits, generic errors; never log search terms. This single-factor lookup intentionally trades privacy for convenience; knowing another person's name/phone can expose their order and personalization. Rate limiting reduces abuse but does not prove ownership. Owner should acknowledge this residual risk before launch; stronger lookup is outside approved v1 unless requested.

## 9. Brand and UX

**Permanent Storefront & Admin Design Requirements (applies to all current and future phases):**

- Treat The King-Gallery storefront as an extended version of Tripleo's storefront, with additional pages and functionality rather than a redesigned website.
- Reuse Tripleo's existing storefront UX/UI and presentation code as closely as possible across all current and future customer-facing pages (homepage, university/collection/product browsing, cart, jersey customization, checkout, and public order tracking).
- **Explicit page-specific exception (`/checkout/success`):** The Order Success page uses a minimal, editorial monochrome fashion-brand layout displaying only the animated checkmark, `"ORDER placed."`, Thai confirmation message, closing thank-you note, and two primary actions (`Track Order`, `Continue Shopping`), with all order details omitted from this screen while preserved in the database and accessible via `/tracking`.
- Introduce new UI elements only when required by The King-Gallery's additional functionality (such as the dynamic University → Collection → Product hierarchy and per-jersey customization). All new customer-facing pages and components must feel like native extensions of Tripleo's existing design.
- Do not introduce unnecessary marketing copy, promotional sections, or decorative elements.
- Preserve the current The King-Gallery Admin Dashboard design and UX/UI; do not replace it with Tripleo's admin design.
- Preserve the existing architecture, business logic, security controls, and Light/Dark/System theme system.

Support Light, Dark, and System theme preferences (default System) across both storefront and admin using shared monochrome semantic tokens in `styles/tokens.css`, with storefront and admin preferences persisted independently (`kinggallery.theme.storefront.v1` vs `kinggallery.theme.admin.v1`). Never auto-invert product photography, QR codes, uploaded artwork, or size charts. Thai primary; concise English headings/labels matching Tripleo's tone. No language switcher required. Homepage: Tripleo's `Select your / university` layout with short functional intro, hairline divider, university count, and compact text-only university cards (no university covers, logos, image placeholders, or campus index numbers in storefront or admin). Minimal sticky header with wordmark, contextual university tag, Track Order, Cart, and Theme Switcher; minimal footer. Unified Tripleo step progress indicator across collection, shop, cart, and customization routes. University pages list collections; collection shop replicates Tripleo's product grid and 4-area product cards (`media`, `info`, `sizes`, `action` — one product per row on mobile, multi-column on wider screens) with contain-framed clickable gallery images, dynamic size-adjusted pricing, per-size surcharge markers, quantity stepper, and direct Add to Cart (plus sibling collection tabs, Size Chart modal, and closed-collection notice). Product detail uses full-image contain gallery swipe, dots/thumbnails, accessible lightbox, size chart modal, clear pricing/surcharge selection, and sticky bottom action bar. Subtle transitions only; respect reduced motion. Checkout and admin prioritize usability over decoration.

Responsive from 320px upward; no accidental horizontal overflow (intentional scrollable data tables allowed), keyboard access, visible focus, accessible labels/contrast and touch targets. Sticky actions where helpful without obscuring forms; handle safe areas and mobile keyboards. Provide loading, empty, closed, unavailable and error states. Mobile Lighthouse performance target >=90 on representative pages and good Core Web Vitals; measure, not guarantee.

## 10. Delivery constraints and decisions to verify

No automated test code, test frameworks, test fixtures or copied Tripleo tests; use lint, type checking, production builds, manual browser/E2E verification and code/security review. Selective reuse only; no legacy Google Drive/Sheets runtime or migration utilities. Fresh independent resources. Follow the Automatic Git Workflow in AGENTS.md. Changes to this specification require owner approval.

Before production, verify actual branding assets, initial prices and per-size fees, size charts, pickup locations, merchant QR/payee, manufacturing limits for printed text, actual quantity/request resource ceiling, privacy notice/retention policy and operational status handling. Proposed design defaults in this document are not claims about existing business data. No live integration is assumed working until manually verified.
