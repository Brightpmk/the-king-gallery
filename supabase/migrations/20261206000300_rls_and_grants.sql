-- ============================================================================
-- The King-Gallery — Phase 2 Migration 3: Row-Level Security & Least Grants
-- ============================================================================
-- Enforces deny-by-default browser access across every application table and
-- restricts all table and RPC permissions exclusively to service_role.
-- ============================================================================

-- ── 1. Enable RLS & Deny Direct Browser Access on All Tables ────────────────

alter table public.universities enable row level security;
alter table public.collections enable row level security;
alter table public.collection_size_surcharges enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.pickup_points enable row level security;
alter table public.store_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.rate_limit_buckets enable row level security;

drop policy if exists "Deny direct browser access to universities" on public.universities;
drop policy if exists "Deny direct browser access to collections" on public.collections;
drop policy if exists "Deny direct browser access to collection_size_surcharges" on public.collection_size_surcharges;
drop policy if exists "Deny direct browser access to products" on public.products;
drop policy if exists "Deny direct browser access to product_images" on public.product_images;
drop policy if exists "Deny direct browser access to pickup_points" on public.pickup_points;
drop policy if exists "Deny direct browser access to store_settings" on public.store_settings;
drop policy if exists "Deny direct browser access to orders" on public.orders;
drop policy if exists "Deny direct browser access to order_items" on public.order_items;
drop policy if exists "Deny direct browser access to rate_limit_buckets" on public.rate_limit_buckets;

create policy "Deny direct browser access to universities"
  on public.universities for all using (false) with check (false);

create policy "Deny direct browser access to collections"
  on public.collections for all using (false) with check (false);

create policy "Deny direct browser access to collection_size_surcharges"
  on public.collection_size_surcharges for all using (false) with check (false);

create policy "Deny direct browser access to products"
  on public.products for all using (false) with check (false);

create policy "Deny direct browser access to product_images"
  on public.product_images for all using (false) with check (false);

create policy "Deny direct browser access to pickup_points"
  on public.pickup_points for all using (false) with check (false);

create policy "Deny direct browser access to store_settings"
  on public.store_settings for all using (false) with check (false);

create policy "Deny direct browser access to orders"
  on public.orders for all using (false) with check (false);

create policy "Deny direct browser access to order_items"
  on public.order_items for all using (false) with check (false);

create policy "Deny direct browser access to rate_limit_buckets"
  on public.rate_limit_buckets for all using (false) with check (false);

-- ── 2. Revoke Table Privileges from Public / Browser Roles ──────────────────

revoke all on table
  public.universities,
  public.collections,
  public.collection_size_surcharges,
  public.products,
  public.product_images,
  public.pickup_points,
  public.store_settings,
  public.orders,
  public.order_items,
  public.rate_limit_buckets
from public, anon, authenticated;

-- ── 3. Explicit Server-Only Grants to service_role ──────────────────────────

grant usage on schema public to service_role;

grant select, insert, update, delete on table
  public.universities,
  public.collections,
  public.collection_size_surcharges,
  public.products,
  public.product_images,
  public.pickup_points,
  public.orders,
  public.rate_limit_buckets
to service_role;

-- store_settings is a singleton row: allow read/update (insert only for seed).
grant select, insert, update on table public.store_settings to service_role;

-- order_items are immutable snapshots once inserted; deletes cascade via orders.
grant select, insert, delete on table public.order_items to service_role;

-- ── 4. Restrict All Helper Functions & RPCs to service_role ─────────────────

revoke all on function
  public.kg_set_updated_at(),
  public.kg_bump_store_settings_version(),
  public.kg_normalize_tracking_name(text),
  public.kg_normalize_tracking_phone(text),
  public.kg_is_valid_jersey_size(text),
  public.kg_has_unique_elements(text[]),
  public.kg_is_valid_surcharge_map(jsonb),
  public.kg_filter_unreferenced_media(text[]),
  public.create_order_with_items(jsonb, jsonb),
  public.set_product_image_order(uuid, text[]),
  public.delete_university_cascade(uuid),
  public.delete_collection_cascade(uuid),
  public.delete_product_cascade(uuid),
  public.delete_order_by_order_id(text),
  public.consume_rate_limit(text, text, integer, integer),
  public.reset_rate_limit(text),
  public.cleanup_expired_rate_limits(integer)
from public, anon, authenticated;

grant execute on function
  public.kg_set_updated_at(),
  public.kg_bump_store_settings_version(),
  public.kg_normalize_tracking_name(text),
  public.kg_normalize_tracking_phone(text),
  public.kg_is_valid_jersey_size(text),
  public.kg_has_unique_elements(text[]),
  public.kg_is_valid_surcharge_map(jsonb),
  public.kg_filter_unreferenced_media(text[]),
  public.create_order_with_items(jsonb, jsonb),
  public.set_product_image_order(uuid, text[]),
  public.delete_university_cascade(uuid),
  public.delete_collection_cascade(uuid),
  public.delete_product_cascade(uuid),
  public.delete_order_by_order_id(text),
  public.consume_rate_limit(text, text, integer, integer),
  public.reset_rate_limit(text),
  public.cleanup_expired_rate_limits(integer)
to service_role;
