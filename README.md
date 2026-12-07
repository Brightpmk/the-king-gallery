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

Configure these server-only variables independently for **Preview** (isolated non-production project where practical) and **Production**:

- `SUPABASE_URL` — dedicated King-Gallery Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — server-only service role key (never exposed to browser)
- `ADMIN_PASSWORD_HASH` — generated via `npm run admin:hash-password` (`base64:` prefix recommended)
- `ADMIN_SESSION_SECRET` — independent cryptographically random secret (>= 32 characters)
- `BLOB_STORE_ID` — dedicated **public** Vercel Blob store ID (catalog images, size charts, payment QR)
- `PAYMENT_SLIP_BLOB_STORE_ID` — dedicated **private** Vercel Blob store ID (customer payment slips only; must differ from `BLOB_STORE_ID`)

Do **not** configure `BLOB_READ_WRITE_TOKEN` or any Google Drive/Sheets variables. Both Blob stores authenticate via **Vercel OIDC** — verify in Vercel Project Settings that Blob OIDC is enabled for every target environment (`Production`, `Preview`, and optionally `Development` if running local Blob tests via `vercel env pull`).

### 2. Supabase Migrations

Apply migrations in lexical order from [supabase/migrations/README.md](supabase/migrations/README.md) (`20261206000100` through `20261206000400`) to The King-Gallery's dedicated Supabase project. Never run destructive down-migrations on production data.

### 3. Pre-Launch Owner Verification Checklist

Before accepting real customer orders:

1. Upload real merchant Payment QR, verify payee name/account label/instructions in `/admin/settings`, and scan the displayed QR on a mobile banking app to confirm it resolves to the right account.
2. Configure real universities, collections, base prices, XS–10XL size surcharges, size charts, pickup points, shipping fees, and optional quantity discount/order cap.
3. Run one disposable end-to-end smoke order on Vercel Preview/Production: upload a real payment slip, confirm atomic order persistence, verify anonymous access to private slips fails while authenticated `/admin/orders/[orderId]` streams the slip cleanly, test `/tracking` lookup, test Production/Sales/Data `.xlsx` downloads in Excel/Google Sheets, and permanently delete the disposable smoke order (confirming private Blob slip cleanup).
4. Review privacy/retention notice and acknowledge the approved single-factor public tracking design (full name or phone).

### 4. Backups, Retention & Rollback

- **Backups:** Enable automated daily PostgreSQL backups / Point-in-Time Recovery (PITR) on Supabase; periodically export the multi-sheet operational Data workbook (`/admin/data`) for offline archival if desired.
- **Payment Slip Retention:** Private payment slips remain in the private Blob store until orders are permanently deleted in `/admin/orders/[orderId]` (which commits DB deletion first, then deletes the private Blob object).
- **Rollback:** Roll back application code by promoting the previous known-good Vercel deployment. Always verify forward/backward schema compatibility before rolling back across database migrations; avoid destructive rollback SQL by default.
