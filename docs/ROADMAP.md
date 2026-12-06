# The King-Gallery — Development Roadmap

Status: Phase 0 baseline complete; Phase 1 foundation complete; Phase 2 database and core business services complete and live-verified; Phase 2.5 light and dark theme foundation complete; Phase 3 admin catalog and store settings complete; Phase 4 storefront, persistent cart, and jersey customization complete; Phase 4.5 UX/UI polish, Tripleo-parity collection shop, and admin simplification complete; Phase 5 checkout, private payment evidence, order confirmation, and public tracking complete (live Vercel Blob OIDC slip upload/download, interactive browser walkthrough, and Lighthouse checks pending owner verification in Preview/Vercel). Read AGENTS.md, PROJECT_SPEC.md and ARCHITECTURE.md before each phase. Tripleo is the primary storefront design template for all storefront/checkout/tracking phases while remaining strictly read-only. Do not proceed beyond current phase until owner approves it. No automated test code of any kind.

## Workflow for every phase

1. Inspect relevant existing code and git status; identify scope and dependencies. Work only in TheKingGallery. Never copy secrets or legacy business data.
2. Implement only current phase. Prefer small, readable modules and proven patterns; do not invent business requirements. Update primary docs if approved changes arise.
3. Run applicable lint, typecheck and production build. Perform manual verification (including both Light and Dark themes for UI changes) and code/security review; explicitly mark unavailable infrastructure checks as not run. No test files, test runners, test fixtures or automated test scripts.
4. Follow the Automatic Git Workflow in AGENTS.md: review git status and diff, run validation checks, commit related changes with a concise Conventional Commit message, and push to the current branch without requesting confirmation. Report changed files, decisions, manual results, commands, commit message, commit hash, push status, owner actions, blockers, and remaining risks.

## Phase 0 — Requirements and design (baseline complete)

Deliverables: PROJECT_SPEC.md, ARCHITECTURE.md, ROADMAP.md; root AGENTS.md maintained by owner; technical handover available from Tripleo. All eight requirement topics confirmed. Design defaults needing verification are explicitly called out in spec, including printed-number length and quantity safety bounds, default-copy semantics, simple promotion details and privacy trade-off. Actual merchant data not yet supplied. No implementation or infrastructure changes in this phase.

## Phase 1 — Project foundation and resource isolation (complete — external provisioning pending owner)

Goal: a clean independent runnable Next.js foundation, not a full copied application.

- [x] Verify workspace paths and empty/new repository state; read AGENTS and handover. Establish package/lockfile, compatible Next.js/React/TypeScript, ESLint, CSS tokens, basic layouts and minimal placeholder pages. Use only required dependencies; no test dependencies.
- [x] Establish folder structure, server-only env validation, Supabase client, basic public/private Blob adapter configuration, shared admin auth foundation and password hash tool as appropriate. Selectively reuse proven reference modules, not legacy Drive/Sheets paths or Tripleo branding/assets.
- [x] Prepare .env.example without values, README setup, .gitignore; ensure new repository has no copied .git or secrets. Do not create production records or apply migrations yet.
- [ ] Owner provisions new Vercel and Supabase projects, isolated public/private Blob stores and credentials as needed for subsequent phases. Preview must not accidentally connect to Tripleo or production data.

Acceptance: app starts, minimal pages render, lint/typecheck/build pass; no test directories/dependencies, no old branding/runtime Google integration; verify no reference repository changes or secret leakage. Report which real services remain unconfigured.

Suggested commit: `chore: initialize King-Gallery project foundation`

## Phase 2 — Database and core business services (complete — fully live verified)

Goal: new relational schema and authoritative rules supporting all later surfaces.

- [x] Write fresh versioned migrations for dynamic universities/collections/products/images, settings, pickup points, per-size surcharges, orders/items snapshots, durable submission identity and rate limiting. Add explicit RLS/grants, indexes, transactional RPCs and constraints. Review catalog cascade vs order history, integer money, delivery/status constraints and lookup normalization.
- [x] Implement typed repositories, domain contracts, pricing/shipping/discount rules, product eligibility, stable order/item identity, validated settings/default copy, idempotency and safe transactional persistence. Keep media compensation boundaries explicit. Provide only owner-approved seed values; use no real customer data from Tripleo.
- [x] Verify live dedicated Supabase project against Migrations 1–4: all 10 tables (exact 140-column TypeScript alignment), structural `store_settings` defaults, triggers, constraints, RPC atomicity/rollback, concurrent idempotency, stale-quote/pricing guards, cascade delete snapshot preservation, shared-media protection, concurrent rate limiting, `service_role` least-privilege revokes (`DELETE store_settings` and `UPDATE order_items` denied `42501`), and `anon`/`authenticated` `42501` denial across all 10 tables and 12 RPCs, with clean zero-residue database teardown.

Acceptance: manual SQL inspection confirms tables, constraints, grants and no browser access; manually inspect known pricing examples (40/45/50 shipping, pickup zero, per-size surcharge, discount threshold), catalog hierarchy and snapshot deletion safety. Check submission uniqueness and RPC atomicity manually in disposable environment; no automated test scripts. Lint/typecheck/build. Report any unverified live operations.

Suggested commit: `feat: add catalog and order database foundation`

## Phase 2.5 — Light & Dark Theme Foundation (complete)

Goal: shared Light, Dark, and System theme foundation for both storefront and admin before building Phase 3+ interfaces.

- [x] Implement Light, Dark, and System theme system (`lib/theme.ts`, `components/ThemeProvider.tsx`) defaulting to System, reacting to OS `prefers-color-scheme` changes, persisting independent storefront (`kinggallery.theme.storefront.v1`) and admin (`kinggallery.theme.admin.v1`) preferences in `localStorage`, and preventing wrong-theme flashes and hydration mismatches via a pre-paint `<head>` script + `useSyncExternalStore`.
- [x] Extend `styles/tokens.css` with complete semantic Light and Dark Black & White Luxury tokens (backgrounds, surfaces, text, borders/dividers, buttons, inputs, cards/dialogs, focus/hover, semantic statuses, shadows/overlays, and contrasting `.surface-light`/`.surface-dark`/`.surface-contrast` editorial bands) without auto-inverting product images, QR codes, artwork, or size charts.
- [x] Build reusable accessible `ThemeSwitcher` component (`components/ThemeSwitcher.tsx`) with Lucide icons, keyboard navigation, and 320px+ mobile touch targets; integrate into `SiteHeader` and update existing foundation pages and styles to use semantic tokens.
- [x] Update `AGENTS.md`, `PROJECT_SPEC.md`, `ARCHITECTURE.md`, and `ROADMAP.md` with permanent Light/Dark theme rules for all subsequent phases.

Acceptance: Light/Dark/System switching, persistence across reload, OS theme reactivity, zero flash/hydration mismatch, storefront/admin key isolation, 320px+ responsiveness, accessible contrast/focus, and lint/typecheck/build/audit pass. (Static SSR output, CSS token hygiene, lint, typecheck, production build, and `npm audit` verified; interactive browser verification pending Chrome launch by owner.)

Suggested commit: `feat: implement light and dark theme foundation`

## Phase 3 — Admin catalog and settings (complete — Phases 3A, 3B & 3C complete)

Goal: owner can configure real catalog without editing code or DB manually.

- [x] **Phase 3A — Admin foundation & University management:** shared password auth (`POST /api/admin/login`, `POST /api/admin/logout`), durable PostgreSQL login rate limiting (5 attempts / 15 min), server-side session gates, responsive `AdminShell` with independent Light/Dark/System theme switcher, and full Universities CRUD (create, edit, activate/deactivate, drag-and-drop + Up/Down reorder, two-stage permanent cascade delete with affected counts, logo/cover public Blob OIDC upload/replace/remove, cache invalidation, and reference-safe media cleanup).
- [x] **Phase 3B — Collection, Product & Gallery management:** university-scoped Collections CRUD, activation & closed visibility (`show_when_closed`), settings-only duplication (inactive default, no products), cover (WebP) & lossless size-chart media uploads, default pricing & individual XS–10XL surcharges, drag-and-drop + Up/Down reordering; collection-scoped Products CRUD, default price prefilling without repricing existing products, individual pricing, XS–10XL available sizes, duplication with safe reference-counted media ownership, reordering, two-stage destructive confirmations; unified Product Gallery workflow (multi-image upload, WebP optimization, atomic cover selection & reorder via `set_product_image_order`, single-image replace/delete with reference-safe Blob cleanup); hierarchical drill-down admin navigation (`/admin/universities/[id]/collections`, `/admin/collections/[id]/products`); live API/DB verification passed (19/19); live Vercel Blob media upload & interactive browser walkthrough pending owner check.
- [x] **Phase 3C — Store Settings, Pickup Points, Promotions & Bulk Management:** `/admin/settings` management for global pricing defaults (`default_base_price_thb`, `default_size_surcharges_thb` XS–10XL, prefill-only without silent repricing), shipping rates (40/5 THB initial defaults with live preview), university-scoped pickup point CRUD/activate/deactivate/drag-and-drop & Up/Down reorder, lossless merchant Payment QR upload/replace/remove (`payment-qr/{uuid}.{ext}` with reference-safe cleanup and `--media-frame-bg` scannable surface) and payee/account/instructions config, quantity discount promotion (min quantity, fixed THB discount, enable/disable), optional order quantity limit (unlimited default), and collection-scoped bulk product price & activate/deactivate management with preview and explicit confirmation dialog; live API/DB verification passed (25/25); live Vercel Blob QR upload & interactive browser walkthrough pending owner check.

Acceptance: manually log in/out; unauthorized API blocked; create university and collection, duplicate settings, create multiple products, confirm prefilled/default semantics, change individual/bulk prices, reorder on desktop/mobile, upload/reorder/delete images, replace QR/chart, deactivate/reactivate/closed visibility, delete disposable hierarchy with counts and confirmation. Verify public media is readable and old/new storage isolation. Check responsive layouts at 320/390/768/desktop, build/lint/typecheck. No checkout UI required yet.

Suggested commit: `feat: build admin catalog and store settings`

## Phase 4 — Storefront and cart foundation (complete — Tripleo design revision applied)

Goal: customer can browse real catalog, build a valid persistent cart, and complete per-jersey personalization using Tripleo's storefront design template.

- [x] **Phase 4A — Storefront (Tripleo design template):** Replicated Tripleo's sticky header (`wordmark`, contextual `uni-tag`, `ติดตามคำสั่งซื้อ`, `Cart`, `ThemeSwitcher`), minimal footer, and homepage (`Select your / university` heading structure, short functional intro, hairline rule, dynamic university count, and compact text-only `uni-card` grid with zero covers/logos/placeholders/promotional banners); university collection selector (`/shop/[university]`) showing active and visible-when-closed collections; collection catalog (`/shop/[university]/[collection]`) with Tripleo `progress-rail` sibling switcher, `SizeChartModal`, closed-collection notices, and single-column mobile / multi-column desktop `product-grid` with contain-framed photography; product detail (`/products/[productId]`) replicating Tripleo's `detail-section` (`ProductGallery` scroll-snap + dots/thumbs + lightbox, inline `SizeChartModal`, `size-opt` selector with surcharges, `qty` stepper, and sticky bottom `action-bar`); full Light/Dark/System semantic token support (`styles/tokens.css`, zero hardcoded colors) without altering the Admin Dashboard.
- [x] **Phase 4B — Persistent Cart & Jersey Customization (Tripleo design template):** hydration-safe persistent cart (`kinggallery.cart.v1`, `useSyncExternalStore`) supporting grouped `(productId, size)` display backed by stable physical-jersey `instanceIds` and per-instance `drafts`; multi-collection support within one university with explicit confirmation dialog before clearing on cross-university switch; live catalog reconciliation endpoint (`POST /api/cart/validate`) validating product availability, closed collections, active sizes, live prices/surcharges, quantity discounts, and configured order limits; full `/cart` page replicating Tripleo's `progress` rail, `cart-row` cards, `summary`, and sticky `action-bar`; dedicated `/checkout/customize` step (plus `/checkout` redirect) replicating Tripleo's `checkout-layout` and `form-block` cards to generate one mandatory name/number form per physical jersey without repeated product images or add/duplicate buttons, validating names and unrestricted literal numbers while preserving drafts across refreshes, navigation, and cart edits. Live API/SSR verification passed (24/24); interactive browser, 320px/Lighthouse mobile baseline, and real Blob media checks pending owner verification.

Acceptance: manual deep links, refresh/back, invalid slugs, hidden/closed catalog, price updates, gallery swipe/lightbox, responsive single-column mobile product cards, keyboard navigation, cart persistence and cross-university confirmation. Verify no overflow and usable 320px widths. Manual Lighthouse baseline on homepage/catalog/detail; record actual results. Lint/typecheck/build.

Suggested commit: `feat: build storefront and persistent cart`

## Phase 4.5 — UX/UI Polish & Simplification (complete)

Goal: bring the Collection Shop and customer-facing flow to full Tripleo parity and simplify admin catalog operations before Phase 5 checkout.

- [x] **Collection Shop Page — Tripleo Parity:** Rebuilt `/shop/[university]/[collection]` (`CollectionShopView.tsx`) to replicate Tripleo's 4-area `.product-card` (`media`, `info`, `sizes`, `action`) with 1 card per row on mobile (`< 640px`), 2 on tablet, 3 on desktop; direct size selection with per-size surcharge markers (`+40`), dynamically updated price and surcharge breakdown on every card, Tripleo `.qty` stepper with `.qty-input`, direct `Add to cart` (`Added ✓`) button reusing persistent cart, university-switch confirmation, and order quantity bounds, clickable gallery links to `/products/[productId]`, closed-collection state (`View gallery`), sibling collection tabs, `SizeChartModal`, and sticky `View cart` action bar; jersey customization remains strictly separate after `/cart`.
- [x] **Unified Storefront Step Progress & Polish:** Added shared Tripleo-aligned `StoreStepProgress` (`University → Collection → Shop → Cart → Customize → Details → Payment → Review`) across `/shop/[university]`, `/shop/[university]/[collection]`, `/cart`, and `/checkout/customize`; removed obsolete `CheckoutStepBar`; aligned `ProductPurchasePanel` (`.qty-input`, `+surcharge` markers, `Add to cart`) and `CartView` (`contain`-framed media, clean alert spacing) with Tripleo's presentation while keeping homepage university cards compact and text-only and maintaining full Light/Dark/System semantic token compliance.
- [x] **Admin Simplification (King-Gallery Admin Design Preserved):** Removed university logo and cover upload/preview/replace/remove UI (`UniversityArtworkControl.tsx`), unused `/api/admin/universities/[id]/artwork` route, and unused university artwork upload/remove service functions while keeping DB columns (`logo_url`, `cover_image_url`) and cascade cleanup compatible without destructive migrations; retained collection covers, size charts, product galleries, and payment QR management; replaced typed slug/ID delete confirmation inputs across `UniversityDeleteDialog`, `CollectionDeleteDialog`, and `ProductDeleteDialog` with a clean two-step button confirmation flow identifying the exact entity, cascade consequences, and affected counts.
- [x] **Documentation & Verification:** Recorded updated standards in `AGENTS.md`, `docs/PROJECT_SPEC.md`, `docs/ARCHITECTURE.md`, and `docs/ROADMAP.md`; validated lint, typecheck, production build, `npm audit`, static token/security checks, and live HTTP/Supabase verification with full cleanup.

Suggested commit: `feat(storefront): align collection shop with Tripleo parity and simplify admin UX`

## Phase 5 — Checkout, private payment and tracking (complete — Phases 5A & 5B complete)

Goal: real guest orders persist safely with correct personalization and payment evidence.

- [x] **Phase 5A — Checkout & Order Submission:** Ephemeral in-memory `CheckoutProvider` mounted in `app/checkout/layout.tsx` (zero customer PII, addresses, transfer timestamps, or slips persisted in `localStorage`) preserving state across `/checkout/customize` → `/checkout/details` → `/checkout/payment` → `/checkout/review` → `/checkout/success` with back navigation; Tripleo-aligned Details (contact, optional Instagram, shipping address or university-scoped active pickup points via uncached `GET /api/checkout/context`), Payment (exact payable total, unoptimized non-inverted merchant QR & payee info from Store Settings, Asia/Bangkok transfer date/time, JPEG/PNG/WebP `<= 4 MiB` slip dropzone with preview), and Review (every physical jersey's customization with literal printed numbers, complete price breakdown, XHR upload progress, duplicate-submit protection, `409 QUOTE_CHANGED` recovery with authoritative `latestQuote`, and cart clear strictly after confirmed persistence); authoritative `POST /api/orders` with same-origin CSRF check, bounded multipart & payload size enforcement, durable PostgreSQL rate limiting (`checkout_submit`), Sharp magic-byte & dimension slip validation, server-recomputed pricing/hierarchy/pickup eligibility, private Blob OIDC upload, atomic `create_order_with_items` RPC, durable idempotency, and safe compensating cleanup. Live HTTP/Supabase verification passed (11/11).
- [x] **Phase 5B — Order Confirmation, Public Tracking & Private Slip Boundary:** Tripleo-aligned `/checkout/success` confirmation page (copyable order ID, payment & fulfillment status badges, itemized jersey personalization, full price breakdown, hidden header cart link, graceful direct-visit fallback); public exact-match tracking (`POST /api/tracking` + `/tracking` `TrackingView`) supporting exact normalized phone OR full name lookup, newest-first bounded pagination (`Load more`), separate payment/fulfillment badges, delivery-aware vertical timeline, itemized jersey printed names/numbers, totals, shipping carrier/tracking when relevant, durable PostgreSQL rate limiting (`public_tracking`, 20/min/source with hashed bucket keys), `private, no-store` headers, zero logged search terms, and strict public projection omitting all contact fields, shipping addresses, staff notes, and private slip refs/URLs; authenticated staff-only private slip endpoint (`GET /api/admin/orders/[orderId]/slip`) enforcing `requireAdminSession()`, `PRIVATE_MEDIA_HEADERS`, and private Blob OIDC read (no Phase 6 order operations or reporting implemented). Live HTTP/Supabase verification passed.

Acceptance: on isolated Preview/local resources, manually submit multi-collection same-university order with distinct names/numbers including leading zeros, refresh drafts, verify size fees/discount/shipping/pickup calculations, required fields, QR/transfer time, valid and invalid slip types, limits, price-change behavior, duplicate click/retry, DB persistence and one item per jersey. Verify failed submission preserves cart, success clears it, private blob anonymous read fails, admin can view slip, unauthenticated viewer rejected, tracking matches exact normalized data and omits contact/slip. Inspect safe logs and failure cleanup where reproducible without unsafe production fault injection. Lint/typecheck/build. (Static build/typecheck/lint/audit and live HTTP/Supabase verification completed; live Vercel Blob OIDC slip upload/read and interactive browser walkthrough pending owner verification in linked Preview/Vercel environment.)

Suggested commit: `feat: implement personalized checkout and order tracking`

## Phase 6 — Order operations, production and reporting

Goal: complete staff workflow from verification to delivery.

- Complete Dashboard, Orders, status updates, shipping details, bulk changes, separate cancel/permanent delete and post-commit slip cleanup. Enforce verified-payment and delivery-compatible transitions as specified. No edits to immutable order/customer/item financial details.
- Implement Production filters and Excel export one row per verified, noncancelled jersey, no contact data. Implement Sales Summary and Data views/export adapted to collection and personalization. Preserve text leading zeros, prevent spreadsheet formula injection, label filter scope and gross/net/discount/shipping metrics, use paging/filtered DB queries.
- Ensure snapshots remain usable after catalog deletion and multiple collections in one order are handled as whole-order fulfillment. No production batch or ERP.

Acceptance: manually verify payment status, production/ready/shipped/pickup/completed transitions, bulk eligible and skipped cases, tracking updates, cancel vs delete, cleanup after successful DB deletion, historical reporting after catalog delete, workbook opens and retains names/numbers/text safely, totals match known manual sample and no sensitive fields in production export. Admin mobile usability; lint/typecheck/build.

Suggested commit: `feat: complete order operations and production reporting`

## Phase 7 — Production readiness and deployment

Goal: verified real-world deployment, not merely a successful build.

- Review all requirements and source reuse, service-role permissions, every privileged endpoint, CSRF/origin protections, session configuration, durable rate limits, tracking exposure, idempotency, upload validation, bounded request sizes, safe cleanup, cache behavior, error/log redaction and export access.
- Owner verifies actual merchant branding, QR scans to correct account, prices, size charts, pickup details, printed-text manufacturing limits, request safety ceiling, privacy notice/retention and acknowledges single-factor tracking risk. Confirm no Google dependencies, no static Blob token and no legacy infrastructure.
- Manual end-to-end walkthrough in Preview and owner-approved production smoke order; verify public/private stores, correct Supabase project, env scopes, OIDC, QR and private slip access. Use disposable order and cleanup only with approval. Do not run destructive checks on real customer data.
- Manual Lighthouse mobile >=90 target on representative homepage, collection and product detail (checkout too where practical); review CWV and accessibility. Check slow mobile network, 320/360/390/430px and tablet/desktop, touch/keyboard, image load, reduced motion, no accidental overflow. Record actual results, remaining issues and any accepted deviations.
- Final lint/typecheck/build, dependency review, README setup/operations and deployment checklist. Owner controls branch merges and production deployment (never force-push or auto-merge branches). Rollback via known compatible deployment; review schema compatibility before any rollback. No destructive rollback SQL by default.

Acceptance: all mandatory manual checks pass or owner explicitly accepts documented limitations; new orders/production exports work without Tripleo, Google Drive/Sheets or shared secrets. No automated test code. Report live vs unverified checks honestly.

Suggested commit: `chore: prepare King-Gallery for production`

## Owner setup checklist (when needed)

- New GitHub repo and workspace already prepared; preserve read-only Tripleo sibling.
- Place these three docs under docs/ and existing AGENTS.md at root; keep technical handover accessible as reference, not a fourth normative spec.
- New Supabase project and migrations; new Vercel project and two Blob stores (public catalog, private slips), OIDC links; isolated preview credentials/resources.
- Configure required env vars independently; no old keys. Supply production assets and operational settings. Review each validated phase before approving the next phase.
