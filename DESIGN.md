# Design System — The King-Gallery Storefront

## Direction

**Minimal Luxury × High-End Fashion (Architectural Gallery Atelier)** on permanent Light Mode (`color-scheme: light`).

The customer-facing storefront treats every jersey collection as a framed exhibition inside a sunlit Bangkok fashion house: real campaign and garment photography leads from the first viewport, while chrome recedes into crisp hairline architecture and unhurried bilingual typography.

> **Strict Boundary:** All storefront tokens (`--kg-*`) and styles live in `styles/storefront.css`, scoped strictly to customer routes via `:has(.site-header)` and storefront components. Shared base files (`styles/tokens.css`, `styles/base.css`, `styles/typography.css`, `styles/layout.css`) and `styles/admin.css` remain completely untouched so the Admin Dashboard stays visually and functionally unchanged.

## Color System

Permanent Light Mode monochrome palette paired with restrained mineral semantic tones (all text pairings meet WCAG 2.1 AA+):

| Token | Value | Role |
| --- | --- | --- |
| `--kg-canvas` | `#FFFFFF` | Pure Gallery Alabaster page ground |
| `--kg-surface` | `#F7F6F3` | Architectural Limestone media plinths, summary surfaces, drawer footers |
| `--kg-surface-raised` | `#EFECE6` | Travertine tonal hover, skeleton shimmer, disabled primary surface |
| `--kg-ink` | `#0D0D0C` | Deep Carbon primary headings, active controls, obsidian CTAs |
| `--kg-ink-2` | `#52514E` | Architectural Slate secondary copy and metadata (7.8:1 on `#FFFFFF`) |
| `--kg-ink-3` | `#61605B` | Quiet Stone captions, helpers, disabled text (5.6:1+ on `#F7F6F3`) |
| `--kg-hairline` | `#E7E5E0` | Primary `1px` architectural partition rule |
| `--kg-hairline-strong` | `#C9C6BE` | Interactive input, size tile, and secondary button borders |
| `--kg-ok` / `--kg-ok-bg` | `#195937` / `#F2F7F4` | Verified / Added confirmation tone |
| `--kg-warn` / `--kg-warn-bg` | `#7A4B0C` / `#FBF7EE` | Closed collection / notice tone |
| `--kg-bad` / `--kg-bad-bg` | `#99221C` / `#FCF3F2` | Validation error / rejected tone |

## Typography

Loaded via `next/font/google` in `app/layout.tsx`:

- **Display (`--kg-font-display`):** `Bodoni Moda` (`400`, upright Roman, `-0.02em` to `-0.026em` tracking, `text-wrap: balance`), echoing the Didone `K` monogram in the official owner-supplied logo. Never accented with mid-sentence single-word italics or tracked-out all-caps eyebrows.
- **UI & Bilingual Thai/Latin (`--kg-font-sans`):** `Anuphan` (`300`, `400`, `500`, `600`) — contemporary Thai neo-grotesque providing crisp Thai diacritic legibility and restrained fashion weights.
- **Numerals:** `font-variant-numeric: tabular-nums` enforced across all prices, quantities, surcharge tags, and counters.
- **Display Formatting:** `formatEditorialTitle()` converts shouting uppercase DB names (e.g., `JET BLACK JERSEY`, `BANGMOD`) into calm editorial title case (`Jet Black Jersey`, `Bangmod`) for display while preserving exact raw strings for order persistence.

## Layout & Component Grammar

- **Balanced 3-Column Header (`SiteHeader`):** Left = `Store` + dynamic `Universities` gallery popover (and active campus collections on wide viewports; slide-in mobile drawer `< 960px`); Center = official `BrandLogo` (`public/brand/king-gallery-logo.png`, original `306×162` proportions); Right = `Track Order` + live `Bag` drawer trigger. Checkout routes use a calm distraction-free header (`minimalCheckout`).
- **Campus-Aware Collection-Grouped Home (`/`):** Top `Campus Edition` tab bar (dynamic active universities with Motion `layoutId` underline) → Responsive Atelier Opening (compact side-by-side lookbook header on mobile `< 720px` and tablet `720–959px` so collection jerseys surface above the fold, expanding to the full asymmetric showcase on desktop `>= 960px` with factual pricing/personalization summary and uncropped `4:5` real collection campaign frame) → Collection-grouped jersey grids (`2` cols mobile, `3` cols tablet/desktop) → responsive service strip (`HomeServiceStrip`: compact expandable hairline disclosure rows on mobile `< 820px`, quiet 3-column architectural specification strip on desktop `>= 820px`).
- **Minimal Fashion Product Cards (`ProductCard`):** Media plinth strictly obeying each collection's admin-configured `productImageAspectRatio` and `productImageFit` (with architectural textile-swatch placeholders when photography is not yet uploaded), a focused single-product Patta-inspired **Quick Add** panel (`QuickAddModal`) triggered by a hover/focus `Quick Add` bar on desktop/tablet (`>= 640px`) and a compact corner `+` button on mobile (`< 640px`) — rendering as a crisp `448px` centered dialog on desktop/tablet and a slide-up bottom sheet on phones showing only the exact opened product image alongside its campus/collection, title, colour, live price & surcharge, 5-column size grid, quantity stepper, live total, and dual `View Details` / `Add to Bag` actions while enforcing per-university order-cap rules — plus clean title/price/swatch metadata.
- **Atelier Product Detail (`/products/[productId]`):** Desktop split (`58%` stacked uncropped `contain` gallery with optical colorway crossfade, rising desktop `Zoom` pill, and fullscreen monochrome lightbox | `42%` sticky purchase rail); mobile swipeable carousel + inline Quantity & full-width obsidian `Add to Bag`. Features **0ms instant Colorway switching** (preloaded sibling variants with garment-focused cropped thumbnail swatches, a gliding shared-element `layoutId` selection ring, and `history.replaceState` URL sync), **in-PDP University Edition switcher**, enabled-only Size grid with surcharge markers & `Size Guide` modal, live rolling `AnimatedValue` price readouts, and smooth CSS-grid `EditorialAccordion` disclosures.
- **Unified Shopping Bag Overlay (`BagDrawer`) & Full Cart (`/cart`):** Header badge displays the combined item count across all universities. When items come from a single university, both `BagDrawer` and `/cart` retain their calm, uncluttered single-campus layout; when 2+ universities have items, items automatically group by university with independent subtotals, discounts, shipping estimates, size/quantity editing, removal, and per-university checkout CTAs (`/checkout/customize?university=<slug>`). `BagDrawer` renders as a full-height `440px` right-side slide-over drawer on tablet/desktop (`>= 768px`) and as a centered white inset popup modal (`6px` subtle radius, dimmed backdrop, safe-area viewport margins, content-adapting height up to `86dvh` with internal item scrolling) on mobile (`< 768px`).
- **Independent Per-University Checkout (`/checkout/*`):** Focused 4-step progress bar (`Personalize → Details → Payment → Review`) scoped to `?university=<slug>` (automatically falling back when 1 university exists or showing a clean university selector when multiple exist); ephemeral contact/delivery/payment state isolated per university; confirmed persistence clears only the purchased university cart and its personalization drafts while preserving all other university carts; serene minimal `/checkout/success` confirmation.

## Motion Grammar

Wrapped in `StorefrontMotionProvider` (`<LazyMotion features={loadMotionFeatures} strict>` asynchronously importing tree-shaken `domMax` via `lib/storefront/motion-features.ts` inside `<MotionConfig reducedMotion="user">`) using a single authoritative luxury fashion curve `LUXURY_EASE = [0.16, 1, 0.3, 1]` for entrances and `EXIT_EASE = [0.4, 0, 1, 1]` for crisper dismissals (zero bounce):

- **Shared-Element Hairline Continuity (`layoutId`):** Active Campus Edition underline, Collection switcher bar, PDP colorway swatch selection ring (`pdp-swatch-ring`), and Tracking mode switcher.
- **Compositor-Only Editorial Reveals & Surfaces:** GPU `clip-path` downward curtain reveals + subtle `1.04 -> 1` image settle on Homepage hero artwork and the desktop `Universities` popover; `900ms` slow editorial photo zoom (`scale(1.028)`) on fine-pointer hover (`@media (hover: hover)`); directional left-origin `scaleX` nav underlines; scroll-elevated frosted sticky header (`data-scrolled="true"`); morphing 2-bar hairline menu trigger (`±45°`); `scaleX` checkout progress bar; and a `2px` top hairline loading indicator on route transitions.
- **First-Appearance Scroll Reveals (`Reveal` / `RevealHeading`):** Progressive, once-only `IntersectionObserver` CSS transitions (`opacity` / `transform` only) on below-the-fold collection headings (masked line-rise), collection metadata, staggered product cards, and atelier service columns. Server markup is always visible, anything already inside the initial viewport never hides or flashes, and revealed items never replay on subsequent scrolls.
- **Tactile Commerce Feedback:** Single-product Patta-inspired Quick Add modal/bottom-sheet (`QuickAddModal`), responsive `BagDrawer` (right slide-over on desktop/tablet; centered scale-fade inset popup on mobile) with `AnimatePresence` item continuity, micro-pop bag counter badge, rolling `AnimatedValue` price readouts, CSS Grid `0fr -> 1fr` `EditorialAccordion` disclosures, subtle `:active` press scale on buttons/sizes/swatches, drag-over highlight on payment slip dropzone, and Order Success SVG checkmark path-draw.
- **Intentional Reduced Motion (`prefers-reduced-motion: reduce`):** Suppresses spatial transforms, curtain clips, and keyframe animations while preserving instant `120ms` opacity, border, and color state confirmations so no content is ever hidden and every purchasing interaction remains responsive.
