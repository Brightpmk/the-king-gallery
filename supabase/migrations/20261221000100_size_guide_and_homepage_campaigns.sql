-- ============================================================================
-- The King-Gallery — Migration 6: Dynamic Size Guide & Homepage Campaigns
-- ============================================================================
-- Adds:
--   1. Structured per-collection `size_guide` JSONB column on `public.collections`
--      while retaining `size_chart_image_url` as an optional illustration and
--      legacy fallback.
--   2. Independent per-university homepage campaign configuration columns on
--      `public.universities` with backward-compatible defaults preserving the
--      existing storefront homepage appearance until customized by staff.
--   3. Reference-safe media tracking updates in `kg_filter_unreferenced_media`
--      and `delete_university_cascade` covering desktop and mobile campaign
--      images.
--
-- Fully backward-compatible: existing rows require no data backfill.
-- ============================================================================

-- ── 1. Structured Collection Size Guide ─────────────────────────────────────

alter table public.collections
  add column if not exists size_guide jsonb;

alter table public.collections
  drop constraint if exists collections_size_guide_valid,
  add constraint collections_size_guide_valid check (
    size_guide is null
    or (
      jsonb_typeof(size_guide) = 'object'
      and size_guide->>'unit' in ('in', 'cm')
      and jsonb_typeof(size_guide->'columns') = 'array'
      and jsonb_typeof(size_guide->'rows') = 'array'
    )
  );

-- ── 2. Per-University Homepage Campaign Configuration ───────────────────────

alter table public.universities
  add column if not exists homepage_campaign_enabled boolean not null default true,
  add column if not exists homepage_featured_collection_id uuid references public.collections(id) on delete set null,
  add column if not exists homepage_campaign_image_url text,
  add column if not exists homepage_campaign_mobile_image_url text,
  add column if not exists homepage_campaign_image_aspect_ratio text not null default '4:5',
  add column if not exists homepage_campaign_image_fit text not null default 'contain',
  add column if not exists homepage_campaign_headline text,
  add column if not exists homepage_campaign_subtitle text,
  add column if not exists homepage_campaign_description text,
  add column if not exists homepage_campaign_cta_label text;

alter table public.universities
  drop constraint if exists universities_homepage_campaign_image_aspect_ratio_valid,
  add constraint universities_homepage_campaign_image_aspect_ratio_valid check (
    homepage_campaign_image_aspect_ratio in ('16:9', '16:10', '4:3', '1:1', '4:5', '3:4', 'auto')
  );

alter table public.universities
  drop constraint if exists universities_homepage_campaign_image_fit_valid,
  add constraint universities_homepage_campaign_image_fit_valid check (
    homepage_campaign_image_fit in ('contain', 'cover')
  );

create index if not exists idx_universities_homepage_featured_collection
  on public.universities (homepage_featured_collection_id)
  where homepage_featured_collection_id is not null;

-- ── 3. Reference-Safe Media Cleanup & Cascade Updates ───────────────────────

create or replace function public.kg_filter_unreferenced_media(p_candidates text[])
returns text[]
language sql
security invoker
set search_path = public
as $$
  with distinct_candidates as (
    select distinct btrim(url) as url
    from unnest(coalesce(p_candidates, '{}'::text[])) as url
    where url is not null and char_length(btrim(url)) > 0
  ),
  still_referenced as (
    select logo_url as url from public.universities where logo_url is not null
    union all
    select cover_image_url as url from public.universities where cover_image_url is not null
    union all
    select homepage_campaign_image_url as url from public.universities where homepage_campaign_image_url is not null
    union all
    select homepage_campaign_mobile_image_url as url from public.universities where homepage_campaign_mobile_image_url is not null
    union all
    select cover_image_url as url from public.collections where cover_image_url is not null
    union all
    select size_chart_image_url as url from public.collections where size_chart_image_url is not null
    union all
    select cover_image_url as url from public.products where cover_image_url is not null
    union all
    select image_url as url from public.product_images
    union all
    select payment_qr_image_url as url from public.store_settings where payment_qr_image_url is not null
  )
  select coalesce(array_agg(dc.url), '{}'::text[])
  from distinct_candidates as dc
  where not exists (
    select 1
    from still_referenced as sr
    where sr.url = dc.url
  );
$$;

create or replace function public.delete_university_cascade(p_university_id uuid)
returns table (
  deleted_university_id uuid,
  deleted_collection_count integer,
  deleted_product_count integer,
  deleted_pickup_point_count integer,
  cleanup_media_urls text[]
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_candidates text[];
  v_collections integer;
  v_products integer;
  v_pickups integer;
begin
  perform 1
  from public.universities
  where id = p_university_id
  for update;

  if not found then
    return;
  end if;

  select count(*) into v_collections
  from public.collections
  where university_id = p_university_id;

  select count(*) into v_products
  from public.products as p
  join public.collections as c on c.id = p.collection_id
  where c.university_id = p_university_id;

  select count(*) into v_pickups
  from public.pickup_points
  where university_id = p_university_id;

  select coalesce(array_agg(url), '{}'::text[]) into v_candidates
  from (
    select logo_url as url from public.universities where id = p_university_id and logo_url is not null
    union all
    select cover_image_url as url from public.universities where id = p_university_id and cover_image_url is not null
    union all
    select homepage_campaign_image_url as url from public.universities where id = p_university_id and homepage_campaign_image_url is not null
    union all
    select homepage_campaign_mobile_image_url as url from public.universities where id = p_university_id and homepage_campaign_mobile_image_url is not null
    union all
    select cover_image_url as url from public.collections where university_id = p_university_id and cover_image_url is not null
    union all
    select size_chart_image_url as url from public.collections where university_id = p_university_id and size_chart_image_url is not null
    union all
    select p.cover_image_url as url
    from public.products as p
    join public.collections as c on c.id = p.collection_id
    where c.university_id = p_university_id and p.cover_image_url is not null
    union all
    select pi.image_url as url
    from public.product_images as pi
    join public.products as p on p.id = pi.product_uuid
    join public.collections as c on c.id = p.collection_id
    where c.university_id = p_university_id
  ) as media;

  delete from public.universities
  where id = p_university_id;

  deleted_university_id := p_university_id;
  deleted_collection_count := v_collections;
  deleted_product_count := v_products;
  deleted_pickup_point_count := v_pickups;
  cleanup_media_urls := public.kg_filter_unreferenced_media(v_candidates);
  return next;
end;
$$;
