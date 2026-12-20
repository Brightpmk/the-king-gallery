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

- Treat The King-Gallery storefront as an extended version of Tripleo's storefront, with additional pages and functionality rather than a redesigned website.
- Reuse Tripleo's existing storefront UX/UI and presentation code as closely as possible across all current and future customer-facing pages (including storefront browsing, cart, customization, checkout, and public order tracking).
- **Explicit page-specific exception (`/checkout/success`):** The Order Success page intentionally departs from Tripleo's receipt layout to present a minimal, premium monochrome fashion-brand confirmation (animated checkmark, `"ORDER placed."`, Thai confirmation message, closing thank-you note, and only two actions: `Track Order` and `Continue Shopping`, with no visible order ID, status cards, delivery details, jersey summaries, or price breakdown). All underlying order persistence and public tracking behavior remain unchanged.
- Introduce new UI elements only when required by The King-Gallery's additional functionality.
- Ensure all new customer-facing pages and states feel like native extensions of Tripleo's existing design.
- Do not introduce unnecessary marketing copy, promotional sections, or decorative elements.
- Preserve the current The King-Gallery Admin Dashboard design and UX/UI. Do not replace it with Tripleo's admin design.
- Keep universities text-only in both storefront and admin UI (no university logo/cover upload controls; retain database columns for compatibility) and use simple two-step button confirmations for destructive admin deletions rather than typed slug/ID inputs.
- Preserve the existing architecture, business logic, security controls, permanent Light Mode semantic tokens, and official store branding.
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
