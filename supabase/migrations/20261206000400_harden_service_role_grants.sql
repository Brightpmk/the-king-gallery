-- ============================================================================
-- The King-Gallery — Phase 2 Migration 4: Harden service_role Table Privileges
-- ============================================================================
-- Supabase projects configure default privileges that grant ALL table rights
-- in schema `public` to `service_role` on table creation.
--
-- Migration 3 granted least-privilege subsets to `service_role` without first
-- revoking inherited default privileges, which left `DELETE` enabled on
-- `public.store_settings` and `UPDATE` enabled on `public.order_items`.
--
-- This migration explicitly revokes those two unnecessary privileges and
-- ensures the singleton `store_settings` row is present.
-- ============================================================================

revoke delete on table public.store_settings from service_role;
revoke update on table public.order_items from service_role;

-- Ensure singleton structural row exists (idempotent).
insert into public.store_settings (singleton_key)
values (true)
on conflict (singleton_key) do nothing;
