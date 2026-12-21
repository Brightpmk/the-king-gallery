-- ============================================================================
-- The King-Gallery — Migration 8: Strict Jersey Personalization Constraints
-- ============================================================================
-- Enforces the updated screen-name and screen-number validation rules on all
-- newly inserted `public.order_items` rows while preserving historical orders
-- intact via PostgreSQL `NOT VALID` check constraints:
--
--   1. printed_name: English letters (A-Z, a-z) and single ASCII spaces
--      between words only, 1–15 characters (no digits or special characters).
--   2. printed_number: 1–3 ASCII digits (0-9) only, stored as literal text to
--      preserve leading zeros (e.g. '007', '07', '00').
-- ============================================================================

alter table public.order_items
  drop constraint if exists order_items_printed_name_valid,
  add constraint order_items_printed_name_valid check (
    char_length(printed_name) between 1 and 15
    and printed_name = btrim(printed_name)
    and printed_name ~ '^[A-Za-z]+( [A-Za-z]+)*$'
  ) not valid;

alter table public.order_items
  drop constraint if exists order_items_printed_number_valid,
  add constraint order_items_printed_number_valid check (
    char_length(printed_number) between 1 and 3
    and printed_number = btrim(printed_number)
    and printed_number ~ '^[0-9]{1,3}$'
  ) not valid;
