# The King-Gallery — Architecture

Status: Phase 0 architecture baseline. PROJECT_SPEC.md is authoritative for business requirements. This is a design, not an assertion that infrastructure or code already exists.

## 1. System boundary and stack

Next.js App Router, React, TypeScript, CSS and design tokens (`styles/tokens.css` for Admin/shared base + `--kg-*` gallery tokens in `styles/storefront.css` for the customer storefront, documented in `DESIGN.md`), `next/font/google` (`Bodoni Moda` + `Anuphan`), Lucide icons, Motion (`motion/react` using strict `<LazyMotion>` with tree-shaken async `domMax` via `lib/storefront/motion-features.ts` wrapped in `StorefrontMotionProvider` with `reducedMotion="user"`); server-only Supabase JS repositories; PostgreSQL; Vercel Blob SDK with OIDC; Sharp; bcryptjs and iron-session; ExcelJS. Use npm and lockfile; select compatible stable versions from the reference where appropriate and verify current installed SDK contracts. No Tailwind/component framework unless owner changes the decision. No Vitest or other automated testing stack.

```
Browser (guest/storefront or authenticated staff)
   -> Next.js pages / route handlers on Vercel
      -> domain rules / server services
         -> Supabase repositories -> PostgreSQL
         -> public Blob adapter -> catalog media / payment QR
         -> private Blob adapter -> payment evidence
```

Separate Git repository, Vercel project, Supabase project, public Blob store, private Blob store and secrets from Tripleo. Prefer isolated nonproduction DB/storage resources for Preview to avoid destructive manual testing on production data. No shared legacy DB or migration of customers. Never copy .env files, credentials, Git metadata, merchant assets or live rows. Tripleo sibling repository is read-only. Resolve actual paths in workspace and verify before copying. Reference handover describes main at commit 01c16b81c553c0c38f3056e12f4c8bb496d2cdf8 (2026-10-28), not confirmed deployment or live schema.

## 2. Code boundaries

Suggested layout (adapt names without altering responsibilities):

```
app/                    # App Router pages, layouts, metadata, API
  shop/[university]/    # collection selector
  shop/[university]/[collection]/
  products/[productId]/
  checkout/             # focused checkout steps
  tracking/
  admin/                # gated admin pages and views
  api/                  # public and authenticated admin handlers
components/             # shared UI, gallery, cart, checkout, admin controls
lib/                    # domain types, pure pricing/cart/validation contracts
lib/server/             # server-only auth, services, cache, storage, limits
lib/server/supabase/    # repository implementations, mappers, server client
styles/                 # design tokens and CSS
supabase/migrations/    # fresh versioned SQL migrations
public/                 # approved static branding assets, placeholders
scripts/                # necessary operational tooling only (e.g. password hash)
docs/                   # PROJECT_SPEC, ARCHITECTURE, ROADMAP
AGENTS.md
README.md
```

Use Server Components for catalog/admin initial loads and authorization; Client Components only for interactive controls. Keep route handlers thin, domain rules shared where safe, business authority on server. Avoid giant all-in-one StorefrontApp and duplicated pricing rules. Explicit DTOs for public catalog, checkout response, tracking, admin list/detail and export. Do not serialize server secrets or raw DB rows into client props. No unnecessary generic repositories or service layers.

Theme & branding architecture: Both storefront and admin render permanently in **Light Mode** (`color-scheme: light`) with zero dark-mode overrides, theme switchers, or `localStorage` theme keys. The storefront uses its dedicated monochrome gallery token set (`--kg-*` in `styles/storefront.css`: `#FFFFFF` gallery ground, `#F7F6F3` limestone plinths, `#EFECE6` travertine surfaces, `#0D0D0C` ink, upright `Bodoni Moda` + `Anuphan` loaded via `next/font/google` in `app/layout.tsx`, scoped strictly to customer pages via `:has(.site-header)` and storefront components), leaving `styles/tokens.css`, `styles/base.css`, `styles/typography.css`, `styles/layout.css`, and `styles/admin.css` completely untouched for the Admin Dashboard. Storefront pages share an async `StorefrontShell` Server Component that loads cached navigation (`getStoreNavigationData`) and pairs with `BagDrawerProvider` / `BagDrawer` mounted in the root layout (strictly inactive on `/admin`). Official store branding uses the owner-supplied The King-Gallery logo (`public/brand/king-gallery-logo.png` rendered via `components/BrandLogo.tsx`) in the storefront header, admin sidebar, and admin login page (with text-based `THE KING-GALLERY` in the storefront footer), paired with `app/icon.png` and `app/apple-icon.png` derived directly from the supplied logo.

## 3. Relational model

Fresh schema, not replay of old business-specific migrations. UUID internal PKs, stable human/business identifiers where useful, timestamps, unique scoped slugs, constraints, explicit indexes. Use integer THB with safe bounded arithmetic. Field names below are proposed logical contracts, not a requirement to use identical SQL spelling.

| Table | Main fields and relationships |
| --- | --- |
| universities | id, slug unique, name_th/name_en, logo/cover reference, homepage_campaign_* (enabled, featured_collection_id FK set null, desktop/mobile campaign image URLs, aspect ratio/fit, optional headline/subtitle/description/CTA label), active, sort_order, timestamps |
| collections | id, university_id FK cascade, slug unique within university, name, description, cover, size_chart reference (optional illustration/fallback), size_guide JSONB (structured unit/columns/rows/note), cover/product image aspect ratio (`16:9`, `16:10`, `4:3`, `1:1`, `4:5`, `3:4`, `auto`) and fit (`contain`, `cover`) settings (defaults `16:10`/`cover` and `4:3`/`contain`), active, show_when_closed, sort_order, default_price_thb, timestamps |
| collection_size_surcharges | collection_id FK cascade, size, surcharge_thb >=0; composite unique; explicit zero/default policy |
| products | id, product_id unique immutable, collection_id FK cascade, name, color, description, base_price_thb >0, available_sizes, active, sort_order, cover reference, timestamps |
| product_images | id, product FK cascade, managed media reference, sort_order, timestamps; unique within gallery |
| store_settings | singleton with global default price and size surcharge map, active first/additional shipping fees, QR reference/payee, nullable max_order_quantity, promotion enabled/minimum/fixed discount, version/update time |
| pickup_points | id, university_id FK cascade, label, address/instructions, active, sort_order |
| orders | id, order_id unique, submission_key unique, request fingerprint, timestamps, customer full_name/phone/instagram, normalized lookup fields, university ID/name snapshots, delivery method, address or pickup ID/label/location snapshots, subtotal/discount/shipping/total integer THB, payment/fulfillment statuses, transfer_at, opaque slip_file_id, shipping provider/tracking |
| order_items | id, item_id unique, order_id FK cascade, university/collection/product stable identifier and name snapshots, color, size, printed_name/printed_number text, quantity fixed 1, base price, surcharge, unit/line totals, timestamps |
| rate_limit_buckets | bounded keys (hashed where appropriate), window/expiry, counter; atomic increment and expiry cleanup; or equivalent independently approved shared limiter |

Orders and item snapshots must not have a cascading FK to live catalog or pickup records. Use stable snapshot IDs without destructive dependencies. Catalog edits/deletes never alter historical names, size charges, quantities or amounts. Use normalized exact-match indexed phone/name columns and indexes for catalog hierarchy/active/sort, order date/status, order_items order/collection/product snapshots, and rate-limit expiry. Ensure consistent size enumeration XS through 10XL and valid nonblank text. Delivery constraints distinguish pickup vs shipping; status values and integer totals have checks; ensure subtotal - discount + shipping = total. Verify cross-table invariants in transaction/service (e.g. sum items, eligibility, university consistency).

Use TIMESTAMPTZ for order and transfer instants, interpret transfer input as Bangkok local time, render/filter using Asia/Bangkok. Preserve literal text identifiers, printed numbers, phones. Do not impose numeric semantics on printed numbers. Explicitly document any technical bounds in schema/server; avoid inconsistent browser and DB validators.

## 4. Database security and transaction contracts

Enable RLS on all business tables, deny anonymous/authenticated direct access; explicitly revoke unnecessary grants and grant required service-role table/function permissions. Supabase service role is server-only; no shopper/staff Supabase Auth needed. Use SECURITY INVOKER RPCs, restricted execute to service_role, explicit schemas/search paths and least necessary privileges. Fresh migrations include tables, constraints, indexes, functions, grants and updated_at behavior. Seed only owner-approved nonsecret configuration; no imported legacy data.

Required transaction patterns:
- Create order with items: one atomic relational transaction, durable unique submission key and payload fingerprint. Validate server-derived pricing and active hierarchy against current configuration, preventing stale price/eligibility races (lock/recheck relevant rows or compare versions within transaction). Insert order and all jersey rows or none. Idempotent repeat returns original successful result only for same canonical payload; conflicting reuse returns conflict. Do not expose another customer's order on guessed keys. Use cryptographically random submission keys.
- Gallery reorder: validate complete current image set, atomically reorder and synchronize cover. Prefer one gallery workflow over separate conflicting cover paths.
- Catalog reorder/bulk update/delete: validate parent scope and targets; transactionally change rows; return managed media references for safe post-commit cleanup. Ensure concurrent mutations cannot delete newly referenced assets. Parent delete cascades catalog only.
- Order delete: atomic order/item deletion returning slip ref; private Blob deletion only after confirmed DB commit. Cancel is a status change. Bulk status operations validate eligibility and return explicit results.

Blob and Postgres cannot share a transaction; implement compensating cleanup and bounded retry/reconciliation guidance. For checkout duplicate races, check existing successful submission before upload, upload each attempt to a unique path, and delete only losing/unreferenced objects. If RPC outcome is uncertain (timeout), query by submission key before deleting; do not delete evidence potentially referenced by committed order. Retain safe diagnostics for unresolved orphan cleanup. No background job infrastructure unless demonstrated necessary.

## 5. Catalog, cart and checkout services

Catalog server reads project active hierarchy and lightweight cover data via batch queries (`getStoreNavigationData`, `getStoreHomeCatalog`, `getStoreUniversity`, `getStoreCollection`) with zero N+1 round-trips; product detail (`getStoreProduct`) preloads sibling collection colorways (with batch-loaded galleries) for 0ms client-side colorway switching, resolves counterpart cross-university editions by collection slug and normalized name/color tokens, and projects active campus pickup points. Closed collections are visible only when configured; no purchasability through direct routes. Cache public reads with tags keyed to catalog/settings scope and invalidate after writes. Never cache private slip or tracking results publicly. Avoid stale checkout pricing: read authoritative settings and catalog and confirm within transactional write. Handle missing/inactive records as recoverable cart errors.

Root persistent cart provider uses the hydration-safe `useSyncExternalStore` pattern (`kinggallery.cart.v1`, schema `v2` storing independent per-university cart buckets with lossless automatic migration from legacy `v1` single-university snapshots and cross-tab `storage` synchronization). Within each university cart, product/size lines group for compact display while tracking stable per-jersey IDs and personalization drafts separately. `BagDrawerProvider` + `BagDrawer` provide instant unified bag access across browsing routes (showing single-university layout when 1 campus is present and grouped per-university subtotals/checkout buttons when 2+ campuses are present), while `/cart` serves full live catalog validation and independent line editing per university. Keep contact/delivery/payment form state and idempotent submission keys ephemeral and strictly isolated per university slug inside `CheckoutProvider`. Checkout routes scope cleanly via `?university=<slug>` (`Personalize → Details → Payment → Review`), preserving refresh/back navigation and clearing only the purchased university cart upon confirmed order persistence; derived totals for display use the same pure calculation rules as the server but do not authorize payment.

Checkout route accepts bounded multipart order JSON and slip. Validate same-origin where appropriate, body size, required fields, allowed product/size, same university, active eligibility, qty cap, per-jersey names/numbers, delivery point, transfer date/time, money and submission key. Server recomputes pricing. Validate file prior to upload, upload private slip, execute RPC, return minimal confirmation. Use accurate HTTP status classes (validation 400/422, conflict 409, auth 401/403, throttling 429, unexpected dependency 5xx). Do not reveal database/SDK errors or PII. Log safe operation names, correlation IDs, error categories and timing. Manual recovery when quote changes after payment must be communicated; never silently replace amount.

## 6. Media and uploads

Two separate Blob stores; access mode is store-wide. OIDC runtime authentication only; do not add BLOB_READ_WRITE_TOKEN. Public media contains product/gallery images, collection covers, size charts and merchant payment QR intended for customer display (universities are text-only without active media uploads, though cascade deletion preserves legacy cleanup safety). Private store contains payment slips only. Use managed path namespaces with non-guessable UUIDs, no customer PII; validate path and store identity before deletion or reads. Do not accept arbitrary remote URLs for privileged fetch/delete operations.

Reuse gallery and optimization patterns: browser pre-resize large product images under request budget, Sharp validate/decode, orient, strip EXIF, resize without upscale, encode WebP (~1600px long edge, practical size target); retain quality for catalog photography. Generate appropriate responsive display sizes where supported. For QR and size charts preserve legibility and QR scannability; avoid lossy transformations that impair scanning. Admin asset upload/replacement must authenticate, validate bytes, dimensions, format and size; ensure shared/duplicated assets are not deleted while referenced (independent copies or explicit reference accounting). DB-first delete then best-effort Blob cleanup; failed DB save cleans only newly uploaded media.

Payment evidence: JPEG/PNG/WebP actual signature and image decode validation, bounded dimensions/pixel count, no unnecessary compression. Design ceiling 4 MiB per slip with bounded multipart JSON and overhead; verify actual platform body limits and cap total request accordingly. Oversized requests get helpful guidance, not unbounded uploads. If large order JSON needs adjustment, design within verified platform limits before launch. Store opaque reference `blob:v1:payment-slips/{orderId}/{uuid}.{ext}` in orders, no URL. Authenticated admin slip route resolves by order ID, verifies ref, fetches private bytes using server OIDC, sets private/no-store, nosniff, no-index and safe content type. No public URL, signed token or raw pathname in tracking or customer response. No Drive fallback or Sheets tooling in new application.

## 7. Routes and contracts

Representative App Router routes; exact naming may be refined in Phase 1/2. Real URLs, deep links, refresh/back navigation, proper not-found states; no hash-driven navigation.

| Route | Boundary |
| --- | --- |
| /, /shop/[university], /shop/[university]/[collection], /products/[productId] | Public catalog, projected data |
| /checkout, /tracking | Guest UI |
| POST /api/orders | Bounded validated checkout, idempotency |
| POST /api/tracking | Exact lookup, rate limit, pagination, no-store |
| /admin/login, /admin/* | Session gate on private pages |
| /api/admin/login, /api/admin/logout | Session lifecycle |
| /api/admin/universities, /api/admin/universities/[id]/campaign-media, /collections, /products, /settings (under admin API) | Authenticated CRUD, scoped mutations, media, ordering/bulk actions |
| /api/admin/orders/[orderId]/slip | Authenticated private evidence stream |
| /api/admin/orders/*, /api/admin/production/*, /api/admin/sales/*, /api/admin/data/* | Authenticated orders, status, reports and downloads |

Every privileged handler independently verifies session, not merely UI/navigation middleware. Mutations check origin/CSRF protection. Admin list/filter/report queries use server-side pagination, stable sorting, bounded page sizes and filtered DB queries; exports intentionally cover selected scope without silent row caps. Use appropriate aggregation/streaming or bounded export limits with explicit feedback rather than accidental truncation. Excel text cells for user-controlled text, no formulas; preserve leading zeros.

## 8. Auth, rate limits and privacy

Reuse shared staff password with bcryptjs hash, iron-session encrypted cookie, HttpOnly, SameSite=Lax, Secure in production, explicit expiry (8 hours baseline). New independent session secret, fail closed if missing, secure logout. No plaintext secrets in repo/browser. All mutations are server-authorized and same-origin protected. Durable rate limiting for login and tracking across serverless instances: atomic PostgreSQL counters with expiry or equivalent shared implementation; avoid process-local Map as sole protection. Start from reference thresholds (5 failed logins per source/15 min; 20 tracking lookups per source/min), adjust based on observed use; do not trust arbitrary forwarded headers. Bound checkout abuse as appropriate. Do not log raw IP unnecessarily or raw search terms; use hashed bucket identifiers where feasible. Handle limiter failures safely.

Public tracking remains deliberately single-factor full-name OR phone lookup with personalization visible; no claim of ownership verification. Exact normalization, bounded input and results, generic not-found, no-store, explicit field projection. Stronger privacy would require changed business requirements. Staff exports and payment evidence are sensitive; apply auth/no-store and retention policy before launch. Use environment separation and redacted diagnostics; never log names, addresses, slip bytes/refs, passwords, tokens or service keys.

## 9. Configuration and operations

Required runtime environment names: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_PASSWORD_HASH, ADMIN_SESSION_SECRET, BLOB_STORE_ID (public), PAYMENT_SLIP_BLOB_STORE_ID (private). Vercel OIDC provided by runtime or fresh local linked-project credentials; no long-lived static Blob token. Document .env.example with placeholders only. Generate password hash via operational script; strong independent session secret (at least 32 characters). Verify actual SDK OIDC support and store bindings; local credentials must not point at Tripleo. No Google env variables.

Use versioned migrations, review SQL before applying to explicitly verified new project. No automatic production schema pushes or destructive changes without owner approval. Preview environment should be isolated; configure separate env scopes, deploy and manual E2E verify. Owner provisions resources and supplies assets. Document rollback as application redeploy plus reviewed compatible schema changes; no destructive down migrations by default.

## 10. Selective reuse map (from TECHNICAL_HANDOVER.md)

| Reference area | Action |
| --- | --- |
| lib/server/supabase/client.ts, auth/request security, session patterns | Reuse and adapt configuration, durable throttling, new namespace |
| lib/server/payment-slip-storage.ts, payment-slip-validation.ts, product-image-pipeline.ts, product-image-client.ts | Reuse private/public OIDC patterns and validation; remove historical Drive branches, fix request limits, verify image decode |
| components/ProductGallery.tsx, SizeChartModal.tsx | Bespoke Minimal Luxury storefront components (`ProductGallery`, `SizeChartModal`) with `AnimatePresence` transitions, uncropped `contain` galleries/lightbox, and dynamic collection size charts |
| components/CartProvider.tsx, lib/cart.ts | Adapt stable individual jersey identities and new namespace |
| lib/catalog.ts, lib/pricing.ts, lib/size-pricing.ts | Rewrite business rules and dynamic hierarchy |
| lib/server/order-service.ts, order-validation.ts, committed RPC patterns | Adapt transaction/compensation; durable idempotency and snapshots |
| app/admin/orders/, app/admin/data/, lib/server/admin-data-workbook.ts, sales summary | Reuse patterns; new filters/schema/production export, paging |
| app/tracking/, tracking-service and rate-limit modules | Minimal Luxury `TrackingView` with `layoutId` mode switcher; adapt projection and durable limiter; retain lookup behavior |
| Storefront UI & styles (`styles/storefront.css`, customer App Router pages) | Greenfield Minimal Luxury × High-End Fashion storefront (`DESIGN.md`: `--kg-*` tokens, `Bodoni Moda` + `Anuphan`, `StorefrontShell`, `HomeCatalogView`, `UniversityCatalogView`, `CollectionShopView`, `ProductCard`/`QuickAddModal`, consolidated `ProductDetailAtelier`, slide-over `BagDrawer`, focused 4-step checkout, purposeful `motion/react`) leaving `styles/admin.css` and `styles/tokens.css` untouched |

Reference known weaknesses to address: process-local deduplication/throttles, row caps, inconsistent integer price validation, slip size above function budget, partial storage/DB writes, redundant cover paths. Do not assume source revision equals deployed revision.

## 11. Quality and verification

Strict prohibition: no automated test code, unit/integration/snapshot/E2E suites, testing dependencies, copied tests, test-only mocks or temporary automated test scripts. Validation is ESLint, TypeScript type check, production build, manual browser checks, manual SQL inspection, code/security review and manual Lighthouse runs. Keep validation reports concise in phase handoff; do not claim live checks not performed. Performance target mobile Lighthouse >=90 and good CWV (LCP <=2.5s, INP <=200ms, CLS <=0.1 at 75th percentile when field data exists); use lab proxies where field data unavailable. No scope expansion, unnecessary abstractions or unsupported claims. Record design changes in the three primary docs; no sprawling per-feature documentation. AGENTS.md must carry permanent agent rules.
