-- ============================================================================
-- The King-Gallery — Phase 2 Migration 2: Transactional RPCs
-- ============================================================================
-- All functions run as SECURITY INVOKER with an explicit search_path = public.
-- Permissions are restricted strictly to service_role in Migration 3.
-- ============================================================================

-- ── 1. Atomic Order Creation with Durable Idempotency & Live Recheck ────────

create or replace function public.create_order_with_items(
  p_order jsonb,
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_submission_key text;
  v_fingerprint text;
  v_existing public.orders%rowtype;
  v_settings public.store_settings%rowtype;
  v_university public.universities%rowtype;
  v_pickup public.pickup_points%rowtype;
  v_inserted public.orders%rowtype;

  v_expected_settings_version integer;
  v_item_count integer;
  v_delivery_method text;
  v_university_id uuid;
  v_pickup_point_id uuid;

  v_merchandise_subtotal integer := 0;
  v_expected_discount integer := 0;
  v_expected_shipping integer := 0;
  v_expected_total integer := 0;
  v_submitted_subtotal integer;
  v_submitted_discount integer;
  v_submitted_shipping integer;
  v_submitted_total integer;

  v_item record;
  v_product record;
  v_live_surcharge integer;
begin
  if jsonb_typeof(p_order) <> 'object' then
    raise exception 'order_payload_invalid' using errcode = '22023';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'order_items_required' using errcode = '23514';
  end if;

  v_submission_key := btrim(coalesce(p_order->>'submission_key', ''));
  v_fingerprint := btrim(coalesce(p_order->>'request_fingerprint', ''));

  if v_submission_key = '' or v_fingerprint = '' then
    raise exception 'submission_identity_required' using errcode = '22023';
  end if;

  -- Serialize concurrent retries sharing the same submission key without
  -- blocking unrelated orders.
  perform pg_advisory_xact_lock(hashtextextended(v_submission_key, 0));

  select *
  into v_existing
  from public.orders as o
  where o.submission_key = v_submission_key;

  if found then
    if v_existing.request_fingerprint = v_fingerprint then
      return jsonb_build_object(
        'outcome', 'replayed',
        'order', jsonb_build_object(
          'id', v_existing.id,
          'order_id', v_existing.order_id,
          'created_at', v_existing.created_at,
          'item_count', v_existing.item_count,
          'merchandise_subtotal_thb', v_existing.merchandise_subtotal_thb,
          'discount_thb', v_existing.discount_thb,
          'net_merchandise_thb', v_existing.net_merchandise_thb,
          'shipping_fee_thb', v_existing.shipping_fee_thb,
          'total_thb', v_existing.total_thb,
          'payment_status', v_existing.payment_status,
          'fulfillment_status', v_existing.fulfillment_status
        )
      );
    end if;

    raise exception 'submission_key_conflict'
      using errcode = '23505',
            detail = 'Submission key already exists with a different payload.';
  end if;

  v_item_count := jsonb_array_length(p_items);
  if (p_order->>'item_count')::integer <> v_item_count then
    raise exception 'item_count_mismatch' using errcode = '23514';
  end if;

  -- Lock singleton store settings for share to prevent quote/write races.
  select *
  into v_settings
  from public.store_settings
  where singleton_key = true
  for share;

  if not found then
    raise exception 'store_settings_missing' using errcode = 'P0001';
  end if;

  if p_order ? 'expected_settings_version'
     and nullif(p_order->>'expected_settings_version', '') is not null then
    v_expected_settings_version := (p_order->>'expected_settings_version')::integer;
    if v_settings.settings_version <> v_expected_settings_version then
      raise exception 'stale_catalog_quote'
        using errcode = 'P0001',
              detail = 'Store settings changed before order submission.';
    end if;
  end if;

  if v_settings.max_order_quantity is not null
     and v_item_count > v_settings.max_order_quantity then
    raise exception 'max_order_quantity_exceeded' using errcode = '23514';
  end if;

  -- Verify target university is active.
  v_university_id := (p_order->>'university_id_snapshot')::uuid;
  select *
  into v_university
  from public.universities as u
  where u.id = v_university_id
  for share;

  if not found or not v_university.active then
    raise exception 'stale_catalog_quote'
      using errcode = 'P0001',
            detail = 'Selected university is no longer active.';
  end if;

  -- Verify delivery method and pickup eligibility.
  v_delivery_method := p_order->>'delivery_method';
  if v_delivery_method = 'pickup' then
    v_pickup_point_id := (p_order->>'pickup_point_id_snapshot')::uuid;
    select *
    into v_pickup
    from public.pickup_points as pp
    where pp.id = v_pickup_point_id
      and pp.university_id = v_university.id
    for share;

    if not found or not v_pickup.active then
      raise exception 'stale_catalog_quote'
        using errcode = 'P0001',
              detail = 'Selected pickup point is not eligible for this university.';
    end if;
  elsif v_delivery_method <> 'shipping' then
    raise exception 'invalid_delivery_method' using errcode = '22023';
  end if;

  -- Re-verify every jersey item against live catalog hierarchy, sizes, and pricing.
  for v_item in
    select
      item.product_uuid_snapshot,
      item.collection_id_snapshot,
      item.size,
      item.quantity,
      item.base_price_thb,
      item.size_surcharge_thb,
      item.unit_price_thb,
      item.line_total_thb
    from jsonb_to_recordset(p_items) as item(
      product_uuid_snapshot uuid,
      collection_id_snapshot uuid,
      size text,
      quantity integer,
      base_price_thb integer,
      size_surcharge_thb integer,
      unit_price_thb integer,
      line_total_thb integer
    )
  loop
    if v_item.quantity <> 1 then
      raise exception 'order_item_quantity_must_be_one' using errcode = '23514';
    end if;

    select
      p.id as product_uuid,
      p.collection_id,
      p.base_price_thb,
      p.available_sizes,
      p.active as product_active,
      c.university_id,
      c.active as collection_active
    into v_product
    from public.products as p
    join public.collections as c on c.id = p.collection_id
    where p.id = v_item.product_uuid_snapshot
    for share of p, c;

    if not found
       or not v_product.product_active
       or not v_product.collection_active
       or v_product.university_id <> v_university.id
       or v_product.collection_id <> v_item.collection_id_snapshot then
      raise exception 'stale_catalog_quote'
        using errcode = 'P0001',
              detail = 'One or more products are inactive or belong to another university.';
    end if;

    if not (v_item.size = any (v_product.available_sizes)) then
      raise exception 'stale_catalog_quote'
        using errcode = 'P0001',
              detail = 'Selected size is no longer available for a product.';
    end if;

    select coalesce(css.surcharge_thb, 0)
    into v_live_surcharge
    from public.collection_size_surcharges as css
    where css.collection_id = v_product.collection_id
      and css.size = v_item.size;

    if not found then
      v_live_surcharge := 0;
    end if;

    if v_item.base_price_thb <> v_product.base_price_thb
       or v_item.size_surcharge_thb <> v_live_surcharge
       or v_item.unit_price_thb <> (v_product.base_price_thb + v_live_surcharge)
       or v_item.line_total_thb <> v_item.unit_price_thb then
      raise exception 'stale_catalog_quote'
        using errcode = 'P0001',
              detail = 'Catalog pricing changed before order submission.';
    end if;

    v_merchandise_subtotal := v_merchandise_subtotal + v_item.line_total_thb;
  end loop;

  -- Authoritative server-side financial verification inside transaction.
  if v_settings.quantity_discount_enabled
     and v_item_count >= v_settings.quantity_discount_min_qty
     and v_settings.quantity_discount_amount_thb > 0 then
    v_expected_discount := least(
      v_settings.quantity_discount_amount_thb,
      v_merchandise_subtotal
    );
  else
    v_expected_discount := 0;
  end if;

  if v_delivery_method = 'pickup' then
    v_expected_shipping := 0;
  else
    v_expected_shipping :=
      v_settings.shipping_first_item_thb
      + ((v_item_count - 1) * v_settings.shipping_additional_item_thb);
  end if;

  v_expected_total :=
    v_merchandise_subtotal - v_expected_discount + v_expected_shipping;

  v_submitted_subtotal := (p_order->>'merchandise_subtotal_thb')::integer;
  v_submitted_discount := (p_order->>'discount_thb')::integer;
  v_submitted_shipping := (p_order->>'shipping_fee_thb')::integer;
  v_submitted_total := (p_order->>'total_thb')::integer;

  if v_submitted_subtotal <> v_merchandise_subtotal
     or v_submitted_discount <> v_expected_discount
     or v_submitted_shipping <> v_expected_shipping
     or v_submitted_total <> v_expected_total then
    raise exception 'stale_catalog_quote'
      using errcode = 'P0001',
            detail = 'Order totals do not match current store pricing.';
  end if;

  insert into public.orders (
    order_id,
    submission_key,
    request_fingerprint,
    created_at,
    full_name,
    phone,
    instagram,
    university_id_snapshot,
    university_slug_snapshot,
    university_name_th_snapshot,
    university_name_en_snapshot,
    delivery_method,
    shipping_address,
    pickup_point_id_snapshot,
    pickup_point_label_snapshot,
    pickup_point_location_snapshot,
    item_count,
    merchandise_subtotal_thb,
    discount_thb,
    net_merchandise_thb,
    shipping_fee_thb,
    total_thb,
    shipping_first_rate_snapshot_thb,
    shipping_additional_rate_snapshot_thb,
    quantity_discount_applied,
    quantity_discount_min_qty_snapshot,
    quantity_discount_amount_snapshot_thb,
    payment_status,
    fulfillment_status,
    transfer_at,
    slip_file_id
  )
  values (
    p_order->>'order_id',
    v_submission_key,
    v_fingerprint,
    coalesce((p_order->>'created_at')::timestamptz, now()),
    btrim(p_order->>'full_name'),
    btrim(p_order->>'phone'),
    nullif(btrim(coalesce(p_order->>'instagram', '')), ''),
    v_university.id,
    v_university.slug,
    v_university.name_th,
    v_university.name_en,
    v_delivery_method,
    case
      when v_delivery_method = 'shipping'
        then btrim(p_order->>'shipping_address')
      else null
    end,
    case when v_delivery_method = 'pickup' then v_pickup.id else null end,
    case when v_delivery_method = 'pickup' then v_pickup.label else null end,
    case
      when v_delivery_method = 'pickup' then v_pickup.location_instructions
      else null
    end,
    v_item_count,
    v_merchandise_subtotal,
    v_expected_discount,
    v_merchandise_subtotal - v_expected_discount,
    v_expected_shipping,
    v_expected_total,
    case
      when v_delivery_method = 'shipping' then v_settings.shipping_first_item_thb
      else 0
    end,
    case
      when v_delivery_method = 'shipping'
        then v_settings.shipping_additional_item_thb
      else 0
    end,
    v_expected_discount > 0,
    case
      when v_expected_discount > 0 then v_settings.quantity_discount_min_qty
      else null
    end,
    case
      when v_expected_discount > 0 then v_settings.quantity_discount_amount_thb
      else null
    end,
    'pending',
    'new',
    (p_order->>'transfer_at')::timestamptz,
    p_order->>'slip_file_id'
  )
  returning * into v_inserted;

  insert into public.order_items (
    order_uuid,
    order_id,
    item_id,
    sequence_number,
    university_id_snapshot,
    university_name_th_snapshot,
    university_name_en_snapshot,
    collection_id_snapshot,
    collection_slug_snapshot,
    collection_name_snapshot,
    product_uuid_snapshot,
    product_id_snapshot,
    product_name_snapshot,
    color_snapshot,
    size,
    printed_name,
    printed_number,
    quantity,
    base_price_thb,
    size_surcharge_thb,
    unit_price_thb,
    line_total_thb,
    created_at
  )
  select
    v_inserted.id,
    v_inserted.order_id,
    item.item_id,
    item.sequence_number,
    v_university.id,
    v_university.name_th,
    v_university.name_en,
    c.id,
    c.slug,
    c.name,
    p.id,
    p.product_id,
    p.name,
    p.color,
    item.size,
    btrim(item.printed_name),
    btrim(item.printed_number),
    1,
    item.base_price_thb,
    item.size_surcharge_thb,
    item.unit_price_thb,
    item.line_total_thb,
    v_inserted.created_at
  from jsonb_to_recordset(p_items) as item(
    item_id text,
    sequence_number integer,
    collection_id_snapshot uuid,
    product_uuid_snapshot uuid,
    size text,
    printed_name text,
    printed_number text,
    base_price_thb integer,
    size_surcharge_thb integer,
    unit_price_thb integer,
    line_total_thb integer
  )
  join public.products as p on p.id = item.product_uuid_snapshot
  join public.collections as c on c.id = p.collection_id;

  return jsonb_build_object(
    'outcome', 'created',
    'order', jsonb_build_object(
      'id', v_inserted.id,
      'order_id', v_inserted.order_id,
      'created_at', v_inserted.created_at,
      'item_count', v_inserted.item_count,
      'merchandise_subtotal_thb', v_inserted.merchandise_subtotal_thb,
      'discount_thb', v_inserted.discount_thb,
      'net_merchandise_thb', v_inserted.net_merchandise_thb,
      'shipping_fee_thb', v_inserted.shipping_fee_thb,
      'total_thb', v_inserted.total_thb,
      'payment_status', v_inserted.payment_status,
      'fulfillment_status', v_inserted.fulfillment_status
    )
  );
end;
$$;

-- ── 2. Atomic Product Gallery Reorder & Cover Sync ──────────────────────────

create or replace function public.set_product_image_order(
  p_product_uuid uuid,
  p_image_urls text[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_existing_count integer;
  v_matched_count integer;
begin
  perform 1
  from public.products as p
  where p.id = p_product_uuid
  for update;

  if not found then
    raise exception 'product_not_found' using errcode = 'P0002';
  end if;

  if p_image_urls is null or coalesce(array_length(p_image_urls, 1), 0) = 0 then
    select count(*) into v_existing_count
    from public.product_images
    where product_uuid = p_product_uuid;

    if v_existing_count > 0 then
      raise exception 'gallery_set_mismatch' using errcode = '22023';
    end if;

    update public.products
    set cover_image_url = null
    where id = p_product_uuid;
    return;
  end if;

  if not public.kg_has_unique_elements(p_image_urls) then
    raise exception 'gallery_duplicate_urls' using errcode = '22023';
  end if;

  select count(*) into v_existing_count
  from public.product_images
  where product_uuid = p_product_uuid;

  select count(*) into v_matched_count
  from public.product_images
  where product_uuid = p_product_uuid
    and image_url = any (p_image_urls);

  if v_existing_count <> array_length(p_image_urls, 1)
     or v_matched_count <> v_existing_count then
    raise exception 'gallery_set_mismatch' using errcode = '22023';
  end if;

  update public.product_images as pi
  set sort_order = ordered.position - 1
  from (
    select url, ordinality as position
    from unnest(p_image_urls) with ordinality as t(url, ordinality)
  ) as ordered
  where pi.product_uuid = p_product_uuid
    and pi.image_url = ordered.url;

  update public.products as p
  set cover_image_url = p_image_urls[1]
  where p.id = p_product_uuid;
end;
$$;

-- ── 3. Reference-Safe Catalog Media Cleanup Helper ──────────────────────────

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

-- ── 4. Transactional Catalog Cascade Deletes (Historical Orders Untouched) ──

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

create or replace function public.delete_collection_cascade(p_collection_id uuid)
returns table (
  deleted_collection_id uuid,
  deleted_product_count integer,
  cleanup_media_urls text[]
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_candidates text[];
  v_products integer;
begin
  perform 1
  from public.collections
  where id = p_collection_id
  for update;

  if not found then
    return;
  end if;

  select count(*) into v_products
  from public.products
  where collection_id = p_collection_id;

  select coalesce(array_agg(url), '{}'::text[]) into v_candidates
  from (
    select cover_image_url as url from public.collections where id = p_collection_id and cover_image_url is not null
    union all
    select size_chart_image_url as url from public.collections where id = p_collection_id and size_chart_image_url is not null
    union all
    select cover_image_url as url from public.products where collection_id = p_collection_id and cover_image_url is not null
    union all
    select pi.image_url as url
    from public.product_images as pi
    join public.products as p on p.id = pi.product_uuid
    where p.collection_id = p_collection_id
  ) as media;

  delete from public.collections
  where id = p_collection_id;

  deleted_collection_id := p_collection_id;
  deleted_product_count := v_products;
  cleanup_media_urls := public.kg_filter_unreferenced_media(v_candidates);
  return next;
end;
$$;

create or replace function public.delete_product_cascade(p_product_uuid uuid)
returns table (
  deleted_product_uuid uuid,
  deleted_product_id text,
  cleanup_media_urls text[]
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_candidates text[];
  v_product_id text;
begin
  select p.product_id into v_product_id
  from public.products as p
  where p.id = p_product_uuid
  for update;

  if not found then
    return;
  end if;

  select coalesce(array_agg(url), '{}'::text[]) into v_candidates
  from (
    select cover_image_url as url from public.products where id = p_product_uuid and cover_image_url is not null
    union all
    select image_url as url from public.product_images where product_uuid = p_product_uuid
  ) as media;

  delete from public.products
  where id = p_product_uuid;

  deleted_product_uuid := p_product_uuid;
  deleted_product_id := v_product_id;
  cleanup_media_urls := public.kg_filter_unreferenced_media(v_candidates);
  return next;
end;
$$;

-- ── 5. Atomic Permanent Order Deletion (Returns Slip Ref for Cleanup) ───────

create or replace function public.delete_order_by_order_id(p_order_id text)
returns table (
  deleted_order_id text,
  deleted_slip_file_id text,
  deleted_item_count integer
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_item_count integer;
  v_order public.orders%rowtype;
begin
  if p_order_id is null or char_length(btrim(p_order_id)) = 0 then
    raise exception 'order_id_required' using errcode = '22023';
  end if;

  select count(*) into v_item_count
  from public.order_items as oi
  where oi.order_id = p_order_id;

  delete from public.orders as o
  where o.order_id = p_order_id
  returning * into v_order;

  if not found then
    return;
  end if;

  deleted_order_id := v_order.order_id;
  deleted_slip_file_id := v_order.slip_file_id;
  deleted_item_count := v_item_count;
  return next;
end;
$$;

-- ── 6. Durable Atomic PostgreSQL Rate Limiting ──────────────────────────────

create or replace function public.consume_rate_limit(
  p_bucket_key text,
  p_scope text,
  p_limit integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  current_count integer,
  limit_count integer,
  reset_at timestamptz,
  retry_after_seconds integer
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_new_expiry timestamptz;
  v_count integer;
  v_expires_at timestamptz;
begin
  if p_limit < 1 or p_window_seconds < 1 then
    raise exception 'invalid_rate_limit_parameters' using errcode = '22023';
  end if;

  v_new_expiry := v_now + make_interval(secs => p_window_seconds);

  -- Opportunistically prune a small bounded batch of expired buckets so
  -- table growth stays bounded without requiring external cron jobs.
  delete from public.rate_limit_buckets
  where bucket_key in (
    select rlb.bucket_key
    from public.rate_limit_buckets as rlb
    where rlb.expires_at <= v_now
      and rlb.bucket_key <> p_bucket_key
    order by rlb.expires_at asc
    limit 100
  );

  insert into public.rate_limit_buckets (
    bucket_key,
    scope,
    request_count,
    window_started_at,
    expires_at,
    updated_at
  )
  values (
    p_bucket_key,
    p_scope,
    1,
    v_now,
    v_new_expiry,
    v_now
  )
  on conflict (bucket_key) do update
  set
    scope = excluded.scope,
    request_count = case
      when public.rate_limit_buckets.expires_at <= v_now then 1
      else public.rate_limit_buckets.request_count + 1
    end,
    window_started_at = case
      when public.rate_limit_buckets.expires_at <= v_now then v_now
      else public.rate_limit_buckets.window_started_at
    end,
    expires_at = case
      when public.rate_limit_buckets.expires_at <= v_now then v_new_expiry
      else public.rate_limit_buckets.expires_at
    end,
    updated_at = v_now
  returning
    public.rate_limit_buckets.request_count,
    public.rate_limit_buckets.expires_at
  into v_count, v_expires_at;

  allowed := v_count <= p_limit;
  current_count := v_count;
  limit_count := p_limit;
  reset_at := v_expires_at;
  retry_after_seconds := case
    when v_count <= p_limit then 0
    else greatest(1, ceil(extract(epoch from (v_expires_at - v_now)))::integer)
  end;
  return next;
end;
$$;

create or replace function public.reset_rate_limit(p_bucket_key text)
returns void
language sql
security invoker
set search_path = public
as $$
  delete from public.rate_limit_buckets
  where bucket_key = p_bucket_key;
$$;

create or replace function public.cleanup_expired_rate_limits(
  p_batch_size integer default 500
)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_deleted integer;
begin
  if p_batch_size < 1 or p_batch_size > 10000 then
    raise exception 'invalid_batch_size' using errcode = '22023';
  end if;

  with expired as (
    select bucket_key
    from public.rate_limit_buckets
    where expires_at <= now()
    order by expires_at asc
    limit p_batch_size
  )
  delete from public.rate_limit_buckets as rlb
  using expired
  where rlb.bucket_key = expired.bucket_key;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
