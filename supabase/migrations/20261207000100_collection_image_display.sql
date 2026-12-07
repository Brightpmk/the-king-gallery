-- ============================================================================
-- The King-Gallery — Migration 5: Configurable Collection & Product Image Display
-- ============================================================================
-- Adds independent per-collection image framing settings for storefront
-- collection cover cards and product cards without modifying uploaded images.
--
-- Defaults strictly preserve existing storefront display behavior for all
-- existing collections:
--   - Collection cover cards: 16:10 aspect ratio, cover (Fill)
--   - Product cards:          4:3 aspect ratio,   contain (Fit)
-- ============================================================================

alter table public.collections
  add column if not exists cover_image_aspect_ratio text not null default '16:10',
  add column if not exists cover_image_fit text not null default 'cover',
  add column if not exists product_image_aspect_ratio text not null default '4:3',
  add column if not exists product_image_fit text not null default 'contain';

alter table public.collections
  drop constraint if exists collections_cover_image_aspect_ratio_valid,
  add constraint collections_cover_image_aspect_ratio_valid check (
    cover_image_aspect_ratio in ('16:9', '16:10', '4:3', '1:1', '4:5', '3:4', 'auto')
  );

alter table public.collections
  drop constraint if exists collections_cover_image_fit_valid,
  add constraint collections_cover_image_fit_valid check (
    cover_image_fit in ('contain', 'cover')
  );

alter table public.collections
  drop constraint if exists collections_product_image_aspect_ratio_valid,
  add constraint collections_product_image_aspect_ratio_valid check (
    product_image_aspect_ratio in ('16:9', '16:10', '4:3', '1:1', '4:5', '3:4', 'auto')
  );

alter table public.collections
  drop constraint if exists collections_product_image_fit_valid,
  add constraint collections_product_image_fit_valid check (
    product_image_fit in ('contain', 'cover')
  );
