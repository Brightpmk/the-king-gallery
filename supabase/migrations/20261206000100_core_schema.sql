-- ============================================================================
-- The King-Gallery — Phase 2 Migration 1: Core Relational Schema
-- ============================================================================
-- Fresh PostgreSQL schema for The King-Gallery.
-- Do NOT apply to Tripleo or any non-dedicated database.
--
-- Design highlights:
-- - Dynamic universities -> collections -> products -> product_images hierarchy
-- - Pre-order model (no inventory/stock tables)
-- - Canonical jersey sizes XS through 10XL
-- - Integer THB amounts with database-level financial invariants
-- - Immutable order & order_item snapshots (no FK to mutable catalog/pickup)
-- - Durable submission idempotency and PostgreSQL-backed rate limiting
-- - Safe structural singleton seed for store_settings (no invented prices/QR)
-- ============================================================================

create extension if not exists pgcrypto;

-- ── Pure Helper Functions ───────────────────────────────────────────────────

create or replace function public.kg_set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.kg_bump_store_settings_version()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.settings_version = old.settings_version + 1;
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.kg_normalize_tracking_name(value text)
returns text
language sql
immutable
set search_path = public
as $$
  select lower(
    regexp_replace(btrim(coalesce(value, '')), '[[:space:]]+', ' ', 'g')
  );
$$;

create or replace function public.kg_normalize_tracking_phone(value text)
returns text
language sql
immutable
set search_path = public
as $$
  with digits as (
    select regexp_replace(coalesce(value, ''), '[^0-9]+', '', 'g') as value
  )
  select case
    when value like '66%' and length(value) >= 10 then '0' || substr(value, 3)
    else value
  end
  from digits;
$$;

create or replace function public.kg_is_valid_jersey_size(value text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select value = any (
    array[
      'XS', 'S', 'M', 'L', 'XL',
      '2XL', '3XL', '4XL', '5XL', '6XL', '7XL', '8XL', '9XL', '10XL'
    ]::text[]
  );
$$;

create or replace function public.kg_has_unique_elements(values_arr text[])
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(array_length(values_arr, 1), 0) = (
    select count(distinct elem)
    from unnest(coalesce(values_arr, '{}'::text[])) as elem
  );
$$;

create or replace function public.kg_is_valid_surcharge_map(payload jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select
    jsonb_typeof(payload) = 'object'
    and not exists (
      select 1
      from jsonb_each(payload) as kv(k, v)
      where not public.kg_is_valid_jersey_size(kv.k)
        or jsonb_typeof(kv.v) <> 'number'
        or char_length(kv.v::text) > 6
        or (kv.v::text !~ '^[0-9]+$')
        or ((kv.v::text)::integer < 0)
        or ((kv.v::text)::integer > 100000)
    );
$$;

-- ── 1. Universities ─────────────────────────────────────────────────────────

create table if not exists public.universities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_th text not null,
  name_en text not null,
  logo_url text,
  cover_image_url text,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint universities_slug_format check (
    char_length(slug) between 1 and 64
    and slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
  ),
  constraint universities_name_th_present check (char_length(btrim(name_th)) > 0),
  constraint universities_name_en_present check (char_length(btrim(name_en)) > 0),
  constraint universities_logo_url_valid check (
    logo_url is null or char_length(btrim(logo_url)) > 0
  ),
  constraint universities_cover_image_url_valid check (
    cover_image_url is null or char_length(btrim(cover_image_url)) > 0
  ),
  constraint universities_sort_order_non_negative check (sort_order >= 0)
);

drop trigger if exists universities_set_updated_at on public.universities;
create trigger universities_set_updated_at
before update on public.universities
for each row
execute function public.kg_set_updated_at();

create index if not exists universities_active_sort_idx
  on public.universities (active, sort_order, created_at);

-- ── 2. Collections ──────────────────────────────────────────────────────────

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null
    references public.universities (id)
    on delete cascade,
  slug text not null,
  name text not null,
  description text,
  cover_image_url text,
  size_chart_image_url text,
  default_price_thb integer not null,
  active boolean not null default false,
  show_when_closed boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint collections_unique_slug_per_university unique (university_id, slug),
  constraint collections_slug_format check (
    char_length(slug) between 1 and 64
    and slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
  ),
  constraint collections_name_present check (char_length(btrim(name)) > 0),
  constraint collections_cover_image_url_valid check (
    cover_image_url is null or char_length(btrim(cover_image_url)) > 0
  ),
  constraint collections_size_chart_url_valid check (
    size_chart_image_url is null or char_length(btrim(size_chart_image_url)) > 0
  ),
  constraint collections_default_price_positive check (default_price_thb > 0),
  constraint collections_sort_order_non_negative check (sort_order >= 0)
);

drop trigger if exists collections_set_updated_at on public.collections;
create trigger collections_set_updated_at
before update on public.collections
for each row
execute function public.kg_set_updated_at();

create index if not exists collections_university_active_sort_idx
  on public.collections (university_id, active, sort_order, created_at);

-- ── 3. Collection Size Surcharges ───────────────────────────────────────────

create table if not exists public.collection_size_surcharges (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null
    references public.collections (id)
    on delete cascade,
  size text not null,
  surcharge_thb integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint collection_size_surcharges_unique_pair unique (collection_id, size),
  constraint collection_size_surcharges_size_valid check (
    public.kg_is_valid_jersey_size(size)
  ),
  constraint collection_size_surcharges_amount_non_negative check (
    surcharge_thb >= 0
  )
);

drop trigger if exists collection_size_surcharges_set_updated_at
  on public.collection_size_surcharges;
create trigger collection_size_surcharges_set_updated_at
before update on public.collection_size_surcharges
for each row
execute function public.kg_set_updated_at();

create index if not exists collection_size_surcharges_collection_idx
  on public.collection_size_surcharges (collection_id);

-- ── 4. Products ─────────────────────────────────────────────────────────────

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  product_id text not null unique,
  collection_id uuid not null
    references public.collections (id)
    on delete cascade,
  name text not null,
  color text not null,
  description text,
  base_price_thb integer not null,
  available_sizes text[] not null,
  cover_image_url text,
  active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_product_id_format check (
    product_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$'
  ),
  constraint products_name_present check (char_length(btrim(name)) > 0),
  constraint products_color_present check (char_length(btrim(color)) > 0),
  constraint products_base_price_positive check (base_price_thb > 0),
  constraint products_available_sizes_present check (
    coalesce(array_length(available_sizes, 1), 0) > 0
  ),
  constraint products_available_sizes_known check (
    available_sizes <@ array[
      'XS', 'S', 'M', 'L', 'XL',
      '2XL', '3XL', '4XL', '5XL', '6XL', '7XL', '8XL', '9XL', '10XL'
    ]::text[]
  ),
  constraint products_available_sizes_unique check (
    public.kg_has_unique_elements(available_sizes)
  ),
  constraint products_cover_image_url_valid check (
    cover_image_url is null or char_length(btrim(cover_image_url)) > 0
  ),
  constraint products_sort_order_non_negative check (sort_order >= 0)
);

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
before update on public.products
for each row
execute function public.kg_set_updated_at();

create index if not exists products_collection_active_sort_idx
  on public.products (collection_id, active, sort_order, created_at);

-- ── 5. Product Images ───────────────────────────────────────────────────────

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_uuid uuid not null
    references public.products (id)
    on delete cascade,
  image_url text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_images_unique_url_per_product unique (product_uuid, image_url),
  constraint product_images_url_present check (char_length(btrim(image_url)) > 0),
  constraint product_images_sort_order_non_negative check (sort_order >= 0)
);

drop trigger if exists product_images_set_updated_at on public.product_images;
create trigger product_images_set_updated_at
before update on public.product_images
for each row
execute function public.kg_set_updated_at();

create index if not exists product_images_product_sort_idx
  on public.product_images (product_uuid, sort_order, created_at, id);

-- ── 6. Pickup Points ────────────────────────────────────────────────────────

create table if not exists public.pickup_points (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null
    references public.universities (id)
    on delete cascade,
  label text not null,
  location_instructions text not null,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pickup_points_label_present check (char_length(btrim(label)) > 0),
  constraint pickup_points_location_present check (
    char_length(btrim(location_instructions)) > 0
  ),
  constraint pickup_points_sort_order_non_negative check (sort_order >= 0)
);

drop trigger if exists pickup_points_set_updated_at on public.pickup_points;
create trigger pickup_points_set_updated_at
before update on public.pickup_points
for each row
execute function public.kg_set_updated_at();

create index if not exists pickup_points_university_active_sort_idx
  on public.pickup_points (university_id, active, sort_order, created_at);

-- ── 7. Store Settings (Singleton + Quantity Discount Configuration) ─────────

create table if not exists public.store_settings (
  singleton_key boolean primary key default true,
  default_base_price_thb integer,
  default_size_surcharges_thb jsonb not null default '{
    "XS": 0, "S": 0, "M": 0, "L": 0, "XL": 0,
    "2XL": 0, "3XL": 0, "4XL": 0, "5XL": 0,
    "6XL": 0, "7XL": 0, "8XL": 0, "9XL": 0, "10XL": 0
  }'::jsonb,
  shipping_first_item_thb integer not null default 40,
  shipping_additional_item_thb integer not null default 5,
  payment_qr_image_url text,
  payment_payee_name text,
  payment_account_label text,
  payment_instructions text,
  max_order_quantity integer,
  quantity_discount_enabled boolean not null default false,
  quantity_discount_min_qty integer not null default 10,
  quantity_discount_amount_thb integer not null default 0,
  settings_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_settings_singleton_only check (singleton_key = true),
  constraint store_settings_default_price_positive check (
    default_base_price_thb is null or default_base_price_thb > 0
  ),
  constraint store_settings_default_surcharges_valid check (
    public.kg_is_valid_surcharge_map(default_size_surcharges_thb)
  ),
  constraint store_settings_shipping_first_non_negative check (
    shipping_first_item_thb >= 0
  ),
  constraint store_settings_shipping_additional_non_negative check (
    shipping_additional_item_thb >= 0
  ),
  constraint store_settings_payment_qr_valid check (
    payment_qr_image_url is null or char_length(btrim(payment_qr_image_url)) > 0
  ),
  constraint store_settings_max_order_qty_positive check (
    max_order_quantity is null or max_order_quantity >= 1
  ),
  constraint store_settings_discount_min_qty_positive check (
    quantity_discount_min_qty >= 1
  ),
  constraint store_settings_discount_amount_non_negative check (
    quantity_discount_amount_thb >= 0
  ),
  constraint store_settings_version_positive check (settings_version >= 1)
);

drop trigger if exists store_settings_bump_version on public.store_settings;
create trigger store_settings_bump_version
before update on public.store_settings
for each row
execute function public.kg_bump_store_settings_version();

-- Safe structural seed only: approved shipping defaults (40/5 THB), disabled
-- quantity discount, unlimited max order quantity, null price and payment QR.
insert into public.store_settings (singleton_key)
values (true)
on conflict (singleton_key) do nothing;

-- ── 8. Orders (Independent Historical Snapshots + Durable Idempotency) ──────

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_id text not null unique,
  submission_key text not null unique,
  request_fingerprint text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Customer contact (phone preserved as literal text; normalized separately)
  full_name text not null,
  full_name_search text generated always as (
    public.kg_normalize_tracking_name(full_name)
  ) stored,
  phone text not null,
  phone_search text generated always as (
    public.kg_normalize_tracking_phone(phone)
  ) stored,
  instagram text,

  -- University snapshot (intentionally NO foreign key to public.universities)
  university_id_snapshot uuid not null,
  university_slug_snapshot text not null,
  university_name_th_snapshot text not null,
  university_name_en_snapshot text not null,

  -- Delivery & pickup snapshot (intentionally NO foreign key to pickup_points)
  delivery_method text not null,
  shipping_address text,
  pickup_point_id_snapshot uuid,
  pickup_point_label_snapshot text,
  pickup_point_location_snapshot text,

  -- Frozen integer THB pricing & settings snapshots
  item_count integer not null,
  merchandise_subtotal_thb integer not null,
  discount_thb integer not null default 0,
  net_merchandise_thb integer not null,
  shipping_fee_thb integer not null default 0,
  total_thb integer not null,
  shipping_first_rate_snapshot_thb integer not null default 0,
  shipping_additional_rate_snapshot_thb integer not null default 0,
  quantity_discount_applied boolean not null default false,
  quantity_discount_min_qty_snapshot integer,
  quantity_discount_amount_snapshot_thb integer,

  -- Separated payment and fulfillment lifecycles
  payment_status text not null default 'pending',
  fulfillment_status text not null default 'new',
  transfer_at timestamptz not null,
  slip_file_id text not null,
  shipping_provider text,
  tracking_number text,
  staff_notes text,

  constraint orders_order_id_format check (
    order_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$'
  ),
  constraint orders_submission_key_format check (
    submission_key ~ '^[A-Za-z0-9_-]{16,128}$'
  ),
  constraint orders_request_fingerprint_sha256 check (
    request_fingerprint ~ '^[0-9a-f]{64}$'
  ),
  constraint orders_full_name_present check (char_length(btrim(full_name)) > 0),
  constraint orders_phone_present check (char_length(btrim(phone)) > 0),
  constraint orders_university_slug_present check (
    char_length(btrim(university_slug_snapshot)) > 0
  ),
  constraint orders_university_name_th_present check (
    char_length(btrim(university_name_th_snapshot)) > 0
  ),
  constraint orders_university_name_en_present check (
    char_length(btrim(university_name_en_snapshot)) > 0
  ),
  constraint orders_delivery_method_valid check (
    delivery_method in ('shipping', 'pickup')
  ),
  constraint orders_shipping_fields_consistent check (
    (
      delivery_method = 'shipping'
      and char_length(btrim(coalesce(shipping_address, ''))) > 0
      and pickup_point_id_snapshot is null
      and pickup_point_label_snapshot is null
      and pickup_point_location_snapshot is null
    )
    or (
      delivery_method = 'pickup'
      and shipping_address is null
      and pickup_point_id_snapshot is not null
      and char_length(btrim(coalesce(pickup_point_label_snapshot, ''))) > 0
      and char_length(btrim(coalesce(pickup_point_location_snapshot, ''))) > 0
      and shipping_fee_thb = 0
    )
  ),
  constraint orders_item_count_positive check (item_count >= 1),
  constraint orders_merchandise_subtotal_non_negative check (
    merchandise_subtotal_thb >= 0
  ),
  constraint orders_discount_bounded check (
    discount_thb >= 0 and discount_thb <= merchandise_subtotal_thb
  ),
  constraint orders_net_merchandise_consistent check (
    net_merchandise_thb = merchandise_subtotal_thb - discount_thb
  ),
  constraint orders_shipping_fee_non_negative check (shipping_fee_thb >= 0),
  constraint orders_total_consistent check (
    total_thb = merchandise_subtotal_thb - discount_thb + shipping_fee_thb
    and total_thb >= 0
  ),
  constraint orders_shipping_rates_non_negative check (
    shipping_first_rate_snapshot_thb >= 0
    and shipping_additional_rate_snapshot_thb >= 0
  ),
  constraint orders_payment_status_valid check (
    payment_status in ('pending', 'verified', 'review_required', 'rejected')
  ),
  constraint orders_fulfillment_status_valid check (
    fulfillment_status in (
      'new',
      'in_production',
      'ready_for_fulfillment',
      'shipped',
      'ready_for_pickup',
      'completed',
      'cancelled'
    )
  ),
  constraint orders_delivery_fulfillment_compatible check (
    not (delivery_method = 'pickup' and fulfillment_status = 'shipped')
    and not (delivery_method = 'shipping' and fulfillment_status = 'ready_for_pickup')
  ),
  constraint orders_verified_before_fulfillment check (
    fulfillment_status in ('new', 'cancelled')
    or payment_status = 'verified'
  ),
  constraint orders_slip_file_id_private_blob_format check (
    slip_file_id ~ '^blob:v1:payment-slips/[A-Za-z0-9][A-Za-z0-9_-]{2,63}/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$'
  )
);

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
before update on public.orders
for each row
execute function public.kg_set_updated_at();

create index if not exists orders_created_at_idx
  on public.orders (created_at desc, id desc);

create index if not exists orders_payment_status_created_idx
  on public.orders (payment_status, created_at desc);

create index if not exists orders_fulfillment_status_created_idx
  on public.orders (fulfillment_status, created_at desc);

create index if not exists orders_university_snapshot_idx
  on public.orders (university_id_snapshot, created_at desc);

create index if not exists orders_full_name_search_idx
  on public.orders (full_name_search, created_at desc);

create index if not exists orders_phone_search_idx
  on public.orders (phone_search, created_at desc);

-- ── 9. Order Items (One Physical Jersey Snapshot Per Row) ───────────────────

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_uuid uuid not null
    references public.orders (id)
    on delete cascade,
  order_id text not null,
  item_id text not null unique,
  sequence_number integer not null,

  -- Immutable catalog snapshots (intentionally NO foreign keys to live catalog)
  university_id_snapshot uuid not null,
  university_name_th_snapshot text not null,
  university_name_en_snapshot text not null,
  collection_id_snapshot uuid not null,
  collection_slug_snapshot text not null,
  collection_name_snapshot text not null,
  product_uuid_snapshot uuid not null,
  product_id_snapshot text not null,
  product_name_snapshot text not null,
  color_snapshot text not null,
  size text not null,

  -- Mandatory jersey personalization
  printed_name text not null,
  printed_number text not null,

  -- Immutable pricing snapshot (quantity strictly 1 physical jersey)
  quantity integer not null default 1,
  base_price_thb integer not null,
  size_surcharge_thb integer not null default 0,
  unit_price_thb integer not null,
  line_total_thb integer not null,
  created_at timestamptz not null default now(),

  constraint order_items_unique_sequence_per_order unique (order_uuid, sequence_number),
  constraint order_items_item_id_format check (
    item_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,80}$'
  ),
  constraint order_items_sequence_positive check (sequence_number >= 1),
  constraint order_items_catalog_snapshots_present check (
    char_length(btrim(university_name_th_snapshot)) > 0
    and char_length(btrim(university_name_en_snapshot)) > 0
    and char_length(btrim(collection_slug_snapshot)) > 0
    and char_length(btrim(collection_name_snapshot)) > 0
    and char_length(btrim(product_id_snapshot)) > 0
    and char_length(btrim(product_name_snapshot)) > 0
    and char_length(btrim(color_snapshot)) > 0
  ),
  constraint order_items_size_valid check (public.kg_is_valid_jersey_size(size)),
  constraint order_items_printed_name_valid check (
    char_length(printed_name) between 1 and 15
    and printed_name = btrim(printed_name)
    and printed_name ~ '^[A-Za-z0-9]+( [A-Za-z0-9]+)*$'
  ),
  constraint order_items_printed_number_valid check (
    char_length(printed_number) between 1 and 128
    and printed_number = btrim(printed_number)
    and printed_number !~ '[[:cntrl:]]'
  ),
  constraint order_items_quantity_is_one check (quantity = 1),
  constraint order_items_base_price_positive check (base_price_thb > 0),
  constraint order_items_surcharge_non_negative check (size_surcharge_thb >= 0),
  constraint order_items_unit_price_consistent check (
    unit_price_thb = base_price_thb + size_surcharge_thb
  ),
  constraint order_items_line_total_consistent check (
    line_total_thb = unit_price_thb * quantity
  )
);

create index if not exists order_items_order_uuid_seq_idx
  on public.order_items (order_uuid, sequence_number);

create index if not exists order_items_order_id_idx
  on public.order_items (order_id);

create index if not exists order_items_collection_snapshot_idx
  on public.order_items (collection_id_snapshot, created_at desc);

create index if not exists order_items_product_snapshot_idx
  on public.order_items (product_id_snapshot, size);

-- ── 10. Durable Rate-Limit Buckets ──────────────────────────────────────────

create table if not exists public.rate_limit_buckets (
  bucket_key text primary key,
  scope text not null,
  request_count integer not null,
  window_started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  constraint rate_limit_buckets_key_format check (
    char_length(bucket_key) between 8 and 128
    and bucket_key ~ '^[a-z0-9:_-]+$'
  ),
  constraint rate_limit_buckets_scope_present check (
    char_length(btrim(scope)) between 1 and 64
  ),
  constraint rate_limit_buckets_count_positive check (request_count >= 1),
  constraint rate_limit_buckets_window_valid check (expires_at > window_started_at)
);

create index if not exists rate_limit_buckets_expires_at_idx
  on public.rate_limit_buckets (expires_at);
