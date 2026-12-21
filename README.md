# The King-Gallery

Thai-first, mobile-first monochrome luxury pre-order e-commerce platform for personalized university jerseys.

## Documentation

- [Project Specification](docs/PROJECT_SPEC.md) — authoritative business requirements
- [Architecture](docs/ARCHITECTURE.md) — system boundaries, data model, and security design
- [Development Roadmap](docs/ROADMAP.md) — phased delivery plan and acceptance criteria
- [Development Rules](AGENTS.md) — engineering constraints and repository workflow
- [Database Migrations](supabase/migrations/README.md) — versioned PostgreSQL schema and safe apply guide

## Tech Stack

- **Framework:** Next.js App Router, React 19, TypeScript (strict mode)
- **Styling:** Custom permanent Light Mode monochrome CSS design tokens (Tripleo-aligned storefront + King-Gallery admin design, official store logo branding, Thai/English typography)
- **Database:** Supabase PostgreSQL via server-only `@supabase/supabase-js`
- **Storage:** Two isolated Vercel Blob stores (public catalog media and private payment slips) authenticated via Vercel OIDC
- **Media:** Sharp server-side validation and WebP optimization
- **Admin Auth:** Shared staff password (`bcryptjs`) + encrypted HTTP-only cookie (`iron-session`)

## Local Setup

1. Install dependencies from the lockfile:

   ```bash
   npm ci
   ```

2. Create a local environment file from the template (never commit `.env.local`):

   ```bash
   cp .env.example .env.local
   ```

3. Generate a safe `base64:`-encoded bcrypt hash for `ADMIN_PASSWORD_HASH` (immune to Next.js `.env.local` `$` variable expansion):

   ```bash
   npm run admin:hash-password
   ```

4. Populate `.env.local` with **The King-Gallery's own isolated** Supabase project, independent `ADMIN_SESSION_SECRET` (>= 32 characters), and Vercel Blob store IDs. For local Vercel Blob testing with OIDC, link the new Vercel project and pull a fresh OIDC token:

   ```bash
   vercel env pull .env.local
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — start local Next.js dev server
- `npm run lint` — run ESLint across `app`, `components`, `lib`, and `scripts`
- `npm run typecheck` — run strict TypeScript type checking (`tsc --noEmit`)
- `npm run build` — verify production build
- `npm run start` — run production server locally
- `npm run admin:hash-password` — interactively generate a bcrypt hash for `ADMIN_PASSWORD_HASH`

## Infrastructure Isolation

The King-Gallery operates on completely separate Git, Vercel, Supabase, and Vercel Blob resources from the read-only `Trippleo` reference project. Never reuse credentials, project IDs, Blob stores, session secrets, or production data across projects.

## Production Deployment & Operations

### 1. Environment Variables (Vercel Scopes)

The application database is hosted in Supabase Singapore (`ap-southeast-1`). Vercel Functions use Singapore (`sin1`), configured in [vercel.json](vercel.json). Configure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the Singapore project in **Development**, **Preview**, and **Production**. Deploy from `storefront-greenfield` for this cutover and verify the function execution region on a dynamic request after deployment.

Use these server-only settings for each deployment scope:

- `SUPABASE_URL` — dedicated King-Gallery Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — server-only service role key (never exposed to browser)
- `ADMIN_PASSWORD_HASH` — generated via `npm run admin:hash-password` (`base64:` prefix recommended)
- `ADMIN_SESSION_SECRET` — independent cryptographically random secret (>= 32 characters)
- `BLOB_STORE_ID` — dedicated **public** Vercel Blob store ID (catalog images, size charts, payment QR)
- `PAYMENT_SLIP_BLOB_STORE_ID` — dedicated **private** Vercel Blob store ID (customer payment slips only; must differ from `BLOB_STORE_ID`)

Do **not** configure `BLOB_READ_WRITE_TOKEN` or any Google Drive/Sheets variables. Both Blob stores authenticate via **Vercel OIDC** — verify in Vercel Project Settings that Blob OIDC is enabled for every target environment (`Production`, `Preview`, and optionally `Development` if running local Blob tests via `vercel env pull`).

### 2. Supabase Migrations

Singapore Production has all seven [repository migrations](supabase/migrations/README.md), including `20261221000200_checkout_payment_uploads.sql`. Apply that migration before deploying early payment-slip uploads to any other database. With the Supabase CLI linked to the intended project, review `supabase migration list --remote` and `supabase db push --dry-run --remote` before making schema changes.

Vercel Production uses a sensitive, server-only `CRON_SECRET` for the daily abandoned-slip cleanup at 20:00 UTC. Vercel sends it as a bearer credential to `/api/cron/payment-uploads`. Each run handles at most 32 expired reservations. Upload authorization also schedules one bounded cleanup pass after responding. The upload URL grants only PUT access to one unique private object for two minutes. The checkout reservation is usable for two hours, and cleanup waits another 15 minutes before claiming it. Order creation consumes the reservation in the same transaction as the order and its items. Cleanup permanently blocks a claimed reservation from being used to create an order.

### 3. Pre-Launch Owner Verification Checklist

Before accepting real customer orders:

1. Upload real merchant Payment QR, verify payee name/account label/instructions in `/admin/settings`, and scan the displayed QR on a mobile banking app to confirm it resolves to the right account.
2. Configure real universities, collections, base prices, XS–10XL size surcharges, size charts, pickup points, shipping fees, and optional quantity discount/order cap.
3. Verify cart pricing, delivery, and payment review without submitting an order when Preview shares the Singapore production database. Use an isolated environment with its own Blob stores for write-based smoke orders, including slip upload and access, order persistence, tracking, exports, and cleanup.
4. Review privacy/retention notice and acknowledge the approved single-factor public tracking design (full name or phone).

### 4. Backups, Retention & Rollback

- **Backups:** Enable automated daily PostgreSQL backups / Point-in-Time Recovery (PITR) on Supabase; periodically export the multi-sheet operational Data workbook (`/admin/data`) for offline archival if desired.
- **Payment Slip Retention:** Private payment slips remain in the private Blob store until orders are permanently deleted in `/admin/orders/[orderId]` (which commits DB deletion first, then deletes the private Blob object).
- **Cutover and rollback:** Confirm Seoul changes since the backup snapshot are reconciled before switching production. Vercel environment and region changes take effect on new deployments. For an application rollback after cutover, redeploy the known-good revision with the Singapore settings and verify schema compatibility. Promoting an older deployment can restore its original Seoul connection.
