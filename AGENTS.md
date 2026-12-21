# Development Rules

## Reference Codebase

- `../Trippleo` is a read-only technical reference.
- Never modify, delete, or commit changes to the reference project.
- All implementation must take place inside `TheKingGallery`.
- Never copy existing environment secrets, production data, deployment credentials, or infrastructure identifiers.

## Strict Testing Policy

- Do not write automated test code.
- Do not create unit, integration, snapshot, or automated end-to-end test files.
- Do not copy existing test files from Tripleo.
- Do not install testing frameworks or testing-specific dependencies.
- Do not generate mock fixtures solely for automated testing.
- Do not create temporary automated test scripts as a workaround.

Validate implementation using:

- ESLint
- TypeScript type checking
- Production builds
- Manual functional verification
- Manual browser-based end-to-end verification
- Security and business logic review

Only introduce automated tests if the project owner explicitly requests them.

## Code Quality

- Prefer simplicity, readability, and maintainability.
- Avoid overengineering and unnecessary abstractions.
- Reuse proven implementations where appropriate.
- Avoid excessively large components and files with unrelated responsibilities.
- Do not introduce unnecessary dependencies.
- Keep business logic separate from UI components.
- Maintain server-side validation and security.
- Never trust client-submitted prices or order totals.

## Theme & Branding Standards

- Both Storefront and Admin are **permanently Light Mode** (`color-scheme: light` regardless of device or browser preference). Do not add Dark Mode, theme switchers, or system-theme overrides.
- Use semantic Light Mode CSS variables from `styles/tokens.css` instead of hardcoded colors.
- Use the official owner-supplied **The King-Gallery** logo asset (`public/brand/king-gallery-logo.png` via `components/BrandLogo.tsx`, plus `app/icon.png` and `app/apple-icon.png`) across the storefront header, admin sidebar, admin login page, and browser/app icons (the storefront footer uses the text-based `THE KING-GALLERY` brand name). Never invent or redesign the supplied logo.
- Always preserve original colors, transparency, proportions, and clarity for the store logo, product photography, payment QR codes, uploaded artwork, and size charts.

## Storefront & Admin Design Standards

- **Storefront Design System (Minimal Luxury × High-End Fashion — Architectural Gallery Atelier):** The customer-facing storefront uses an art-directed, permanent Light Mode monochrome gallery system (`styles/storefront.css` using `--kg-*` tokens: Gallery Alabaster `#FFFFFF`, Architectural Limestone `#F7F6F3`, Travertine `#EFECE6`, Deep Carbon ink `#0D0D0C`, `1px` hairlines `#E7E5E0`, zero generic rounded SaaS cards or drop shadows; documented in `DESIGN.md`). Previous Tripleo and cold-directory storefront requirements are superseded.
- **Storefront Architecture & UX:** Balanced 3-column luxury header (`Store` + dynamic `Universities` menu / centered official logo / `Track Order` + slide-over `BagDrawer`); campus-aware collection-grouped homepage leading with real collection campaign photography and minimal fashion product grids (with a unified `QuickAddModal` panel — centered dialog on desktop/tablet, bottom sheet on mobile — instead of bloated per-card size matrices); consolidated Atelier Product Detail page (`/products/[productId]`) with instant client-side Colorway switching, in-PDP University Edition switcher, enabled-only size grid + scrollable `Size Guide` modal, and factual expandable accordions; focused 4-step Checkout Progress bar (`Personalize → Details → Payment → Review`) shown exclusively during checkout.
- **Storefront Typography & Motion:** Load `Bodoni Moda` (`400`, upright Roman editorial display echoing the Didone `K` monogram in the official logo) paired with `Anuphan` (`400–600`) for bilingual Thai/Latin UI via `next/font/google` (`app/layout.tsx`). Use Motion (`motion/react` via `StorefrontMotionProvider` with `reducedMotion="user"`) purposefully for transitions (`layoutId` campus/collection/tracking indicators, `BagDrawer`/navigation drawer/modals/lightbox `AnimatePresence`, colorway crossfades, and Order Success SVG checkmark path-draw) without decorative clutter.
- **Minimal Order Success Page (`/checkout/success`):** Displays only the animated checkmark, `"ORDER placed."`, Thai confirmation message, closing thank-you note, and two primary actions (`Track Order` and `Continue Shopping`), omitting visible order ID, status cards, delivery details, jersey summaries, and price breakdown while preserving all underlying order persistence and public tracking behavior.
- Do not introduce unnecessary marketing copy, promotional sections, or decorative elements.
- Preserve the current The King-Gallery Admin Dashboard design and UX/UI (`styles/admin.css`, `styles/tokens.css`, `styles/base.css`, `styles/typography.css`, `styles/layout.css`). Do not redesign or indirectly alter the Admin Dashboard when iterating on the storefront.
- Keep universities text-only in both storefront and admin UI (no university logo/cover upload controls; retain database columns for compatibility) and use simple two-step button confirmations for destructive admin deletions rather than typed slug/ID inputs.
- Preserve configurable per-collection cover/product image aspect ratios and fit settings (including `Auto`), keep product detail galleries and fullscreen lightboxes always uncropped (`contain`), and preserve all existing architecture, business logic, security controls, permanent Light Mode, and official store branding.
- Apply these design standards to all future development phases.

## Development Workflow

- Follow the project specification and development roadmap.
- Complete one development phase at a time.
- Do not implement unrelated features.
- Report significant architectural decisions and unresolved requirements.
- Run lint, type checking, and production build after significant changes.

## Automatic Git Workflow

- After completing every requested implementation, fix, refactor, or documentation change, automatically commit and push the changes to GitHub.
- Generate concise, meaningful Conventional Commit messages based on the actual changes.
- Group related changes into logical commits. Do not create a commit for every individual file edit.
- Run the appropriate validation checks before committing.
- Resolve any validation failures introduced by your changes before pushing.
- Review the Git diff and status before staging files.
- Never commit secrets, credentials, `.env` files, temporary files, build artifacts, or unrelated changes.
- Only commit and push changes within the `TheKingGallery` repository.
- Never modify or push changes to the `Tripleo` reference repository.
- Push to the current working branch.
- Never force-push, rewrite Git history, or automatically merge branches.
- Do not request confirmation for routine commits and pushes.
- If a push fails or a merge conflict occurs, report the issue rather than performing destructive recovery.
- Include the commit message, commit hash, and push status in the final implementation report.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
