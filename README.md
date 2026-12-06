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
- **Styling:** Custom CSS design tokens (monochrome luxury storefront + light/dark admin theme support, Thai/English typography)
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
