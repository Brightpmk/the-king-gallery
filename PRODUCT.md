# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary shoppers:** Thai university students, alumni, and campus groups (primarily KMUTT Bangmod, KMITL Ladkrabang, KMUTNB North Bangkok, plus any admin-added universities) shopping predominantly on mobile phones (320px–430px) as well as desktop, ordering pre-order jerseys for themselves or friend groups with custom printed names and numbers.
- **Secondary users (out of scope for visual redesign):** Staff administrators managing universities, collections, products, orders, payment slips, production exports, sales reporting, and store settings in `/admin`.

## Product Purpose

The King-Gallery is a Thai-first, mobile-first luxury fashion pre-order jersey store for university-specific personalized jerseys. Customers browse collections and jersey colorways effortlessly as guests, select their university edition, colorway, size, and quantity, personalize every physical jersey with a printed name and number, submit manual QR transfer payment proof, and track order production and fulfillment without creating an account.

## Positioning

A contemporary monochrome Thai fashion house for university heritage jerseys — pairing studio-grade editorial lookbook photography and unhurried garment presentation with effortless per-jersey personalization (custom name and literal printed number included in unit price) and transparent Thai Baht pricing.

## Operating Context

- **Pre-order model:** No stock counters or inventory urgency gimmicks; collections are opened or closed manually by staff (closed collections may remain visible for reference without purchasability).
- **Independent university carts & per-university checkout:** Shoppers may freely add products from multiple universities into a unified Shopping Bag without warnings or forced clearing. Items and per-jersey personalization drafts are automatically grouped and persisted independently per university (`v2` schema with lossless migration from legacy `v1` single-university carts), while checkout remains strictly one university per order so each persisted order belongs to a single university and clears only that university's cart upon confirmation.
- **Pricing truth:** All prices are integer Thai Baht (THB), authoritative on the server. Unit price = product base price + collection per-size surcharge (XS–10XL). Shipping = configured first item + additional item rates (currently 40 THB + 5 THB per extra jersey); university pickup is free when active pickup points exist. Optional store-wide quantity discount rule when enabled by admin.
- **Personalization integrity:** Every physical jersey expands into an individual stable instance during checkout personalization. Printed name (English A–Z / 0–9, max 15 chars) and printed number (unrestricted literal text preserving leading zeros/symbols) are required for every jersey; drafts persist locally across refreshes and edits without ever storing customer PII or payment slips in `localStorage`.
- **Payment & tracking:** Manual PromptPay/bank QR transfer verified by staff; slip evidence (JPEG/PNG/WebP ≤ 4 MiB) + Asia/Bangkok transfer date/time; single-factor public order tracking by exact normalized phone or full name with zero exposed PII or slip links.

## Capabilities and Constraints

- **Non-negotiable visual/functional isolation:** Existing Admin Dashboard (`/admin`, `styles/admin.css`, `styles/tokens.css`, `styles/base.css`, `styles/typography.css`, `styles/layout.css`) must remain visually and functionally unchanged.
- **Permanent Light Mode:** Both Storefront and Admin render strictly in Light Mode (`color-scheme: light`), ignoring OS dark mode; no theme switchers.
- **Official Brand Identity:** Preserve the owner-supplied monochrome logo (`public/brand/king-gallery-logo.png` via `components/BrandLogo.tsx`, `app/icon.png`, `app/apple-icon.png`) without redesigning or distorting its proportions. Never alter or filter product photography, collection covers, QR codes, or size charts.
- **Configurable Media Framing:** Respect admin-configured per-collection aspect ratio (`16:9`, `16:10`, `4:3`, `1:1`, `4:5`, `3:4`, `auto`) and fit (`contain`, `cover`) on collection cover cards and product cards; keep product detail galleries and fullscreen lightboxes always uncropped (`contain`).
- **Minimal Order Success:** `/checkout/success` displays a serene minimal confirmation (animated checkmark, `"ORDER placed."`, Thai confirmation message, closing thank-you note, and `Track Order` / `Continue Shopping` actions) omitting visible order details while preserving persistence and tracking.
- **Strict testing policy:** Zero automated tests, test frameworks, or test scripts. Validate via ESLint, TypeScript, production build, live browser inspection, and manual E2E verification.
- **Data honesty:** Do not invent product copy, unavailable assets, promotional countdowns, discounts when disabled, or fake reviews.

## Brand Commitments

- **Brand name:** The King-Gallery (`THE KING-GALLERY`)
- **Design direction (pinned by owner):** Minimal Luxury × High-End Fashion, permanent Light Mode, Thai-first bilingual UI with concise English editorial headings/labels.
- **Official logo:** `public/brand/king-gallery-logo.png` (vertical stacked `THE` beside high-contrast Didone serif `K`, underlined with `THE KING-GALLERY` / `JERSEY STORE`).
- **Craft inspiration (not a template):** `https://ownvirhouse.com/` sets the bar for visual restraint, clean collection-grouped browsing, consolidated product variants, dynamic color imagery, and university selection inside product details — without copying its layouts, typography, or visual identity.

## Evidence on Hand

- Official logo: `public/brand/king-gallery-logo.png` (`306×162`), `app/icon.png`, `app/apple-icon.png`.
- Live Supabase catalog: 3 active universities (`BANGMOD`, `LADKRABANG`, `NORTH BANGKOK`), 4 active collections (`2nd Collection` and `3rd Collection` with real studio editorial 4:5 campaign covers and size charts), 15 active jersey products across 5 colorways (`Jet Black`, `Deep Navy`, `Off White`, `Olive Green`, `Dusty Pink`) with real front+back editorial photography on grass-court backdrops (and North Bangkok products currently without product photos, requiring refined empty-photo framing), active pickup points per campus, and merchant payment QR.
- No invented editorial lifestyle shoots, customer testimonials, or promotional banners beyond actual catalog media.

## Product Principles

1. **Garment photography leads, chrome recedes:** Every shopping screen opens with the actual jersey designs and editorial collection imagery rather than cold administrative menus or wizard chrome.
2. **Unhurried fashion browsing, surgical checkout precision:** Browsing is fluid, collection-grouped, and visual; complex selection (colorway, campus edition, size, size guide) happens seamlessly on the product atelier page, and multi-step progress appears only when checking out.
3. **Mobile-thumb mastery:** Primary actions, colorway/size pickers, bag drawer, personalization inputs, and payment slip uploads feel effortless from 320px upward with zero accidental overflow or cramped tap targets.
4. **Honest luxury:** Every badge, price, discount note, shipping figure, and campus option reflects authoritative live server data — zero fake scarcity, zero filler marketing copy.

## Accessibility & Inclusion

- WCAG 2.1 AA minimum contrast across all light surfaces and interactive states, visible keyboard focus, semantic landmarks, 44px touch targets on mobile controls, safe-area inset handling, and full `prefers-reduced-motion` support (`MotionConfig reducedMotion="user"`).
