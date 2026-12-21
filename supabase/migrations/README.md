# Database Migrations

Versioned PostgreSQL migrations for **The King-Gallery** live in this directory
and must be applied in ascending filename order against a **fresh, dedicated**
Supabase project.

## Migration Files

1. `20261206000100_core_schema.sql` — Extensions, normalization/validation
   helpers, all 10 application tables, constraints, indexes, triggers, and the
   singleton `store_settings` structural default row.
2. `20261206000200_transactional_rpcs.sql` — `SECURITY INVOKER` RPCs for atomic
   order persistence with durable idempotency and live price/eligibility
   rechecks, gallery reordering, reference-safe catalog cascade deletes,
   permanent order deletion, and atomic PostgreSQL rate limiting.
3. `20261206000300_rls_and_grants.sql` — Row-Level Security enablement,
   deny-all browser policies, privilege revocation from `public`/`anon`/
   `authenticated`, and explicit `service_role` table and RPC grants.
4. `20261206000400_harden_service_role_grants.sql` — Explicitly revokes
   Supabase-inherited default `DELETE` on `public.store_settings` and `UPDATE`
   on `public.order_items` from `service_role`, enforcing singleton and
   immutable-snapshot guarantees at the privilege layer.
5. `20261207000100_collection_image_display.sql` — Adds per-collection
   storefront image framing columns (`cover_image_aspect_ratio`,
   `cover_image_fit`, `product_image_aspect_ratio`, `product_image_fit`) with
   check constraints and safe defaults preserving existing behavior (`16:10` /
   `cover` for collection covers; `4:3` / `contain` for product cards).
6. `20261221000100_size_guide_and_homepage_campaigns.sql` — Adds structured
   per-collection `size_guide` JSONB column on `public.collections` (retaining
   `size_chart_image_url` as optional illustration/fallback), adds independent
   per-university homepage campaign configuration columns on
   `public.universities` with backward-compatible defaults (`enabled = true`,
   `4:5` / `contain`), and updates `kg_filter_unreferenced_media` and
   `delete_university_cascade` to include campaign image references.
7. `20261221000200_checkout_payment_uploads.sql` — Adds private checkout
   upload reservations, atomic reservation consumption during order creation,
   and bounded expiry claims for abandoned-slip cleanup. Existing orders and
   their slip references require no backfill.
8. `20261221000300_strict_jersey_personalization_constraints.sql` — Tightens
   `public.order_items` check constraints for screen names (English letters
   `A–Z`/`a–z` with single internal spaces, max 15 chars) and screen numbers
   (1–3 ASCII digits `0–9` preserving leading zeros) using `NOT VALID` so all
   historical orders remain untouched.

## Applying Migrations Safely

Never run these migrations against Tripleo's Supabase project or any shared
production database.

1. Confirm you are targeting the new The King-Gallery Supabase project ref:

   ```bash
   npx supabase login
   npx supabase link --project-ref <YOUR_KING_GALLERY_PROJECT_REF>
   ```

2. Review the pending SQL files and push migrations:

   ```bash
   npx supabase db push --dry-run
   npx supabase db push
   ```

3. Alternatively, execute each `.sql` file in exact filename order in the
   Supabase Dashboard SQL Editor for the dedicated project.

## Manual Verification Checklist (Disposable / Preview DB)

- Confirm RLS is enabled on all 10 tables and `anon`/`authenticated` queries
  return permission denied or zero rows.
- Confirm `store_settings` has 1 singleton row (`shipping_first_item_thb = 40`,
  `shipping_additional_item_thb = 5`, `quantity_discount_enabled = false`,
  `max_order_quantity = null`, `default_base_price_thb = null`,
  `payment_qr_image_url = null`).
- Test `create_order_with_items`:
  - First call returns `outcome = "created"` with order + all jersey rows.
  - Repeat with same `submission_key` and same `request_fingerprint` returns
    `outcome = "replayed"` with the original order and no duplicate row.
  - Repeat with same `submission_key` and different `request_fingerprint` raises
    `23505` (`submission_key_conflict`).
- Test deleting a disposable university/collection/product via cascade RPCs and
  verify existing `orders` and `order_items` snapshots remain intact.
- Test `consume_rate_limit` up to and past `p_limit` and verify `allowed`
  transitions from `true` to `false` with positive `retry_after_seconds`.
