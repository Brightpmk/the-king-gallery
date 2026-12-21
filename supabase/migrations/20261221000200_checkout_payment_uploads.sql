-- A reservation is created before any upload authorization is issued.
create table public.checkout_payment_uploads (
  id uuid primary key,
  submission_key text not null check (submission_key ~ '^[A-Za-z0-9_-]{16,128}$'),
  slip_file_id text not null unique check (
    slip_file_id ~ '^blob:v1:payment-slips/direct/[0-9a-f-]{36}\.(jpg|png|webp)$'
    and split_part(split_part(slip_file_id, '/', 3), '.', 1) = id::text
  ),
  expires_at timestamptz not null default (now() + interval '2 hours'),
  cleanup_after timestamptz not null default (now() + interval '2 hours 15 minutes'),
  deleting boolean not null default false
);

create index checkout_payment_uploads_cleanup_idx
  on public.checkout_payment_uploads (cleanup_after, id);

alter table public.checkout_payment_uploads enable row level security;
revoke all on public.checkout_payment_uploads from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.checkout_payment_uploads to service_role;

create function public.create_order_with_payment_upload(
  p_order jsonb,
  p_items jsonb,
  p_upload_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_key text := p_order->>'submission_key';
  v_existing_slip text;
  v_upload public.checkout_payment_uploads%rowtype;
  v_result jsonb;
begin
  -- Serialize with the existing order RPC, including clients from the prior deployment.
  perform pg_advisory_xact_lock(hashtextextended(v_key, 0));

  select slip_file_id into v_existing_slip
  from public.orders where submission_key = v_key
  for key share;

  if found then
    return public.create_order_with_items(
      jsonb_set(p_order, '{slip_file_id}', to_jsonb(v_existing_slip)), p_items
    );
  end if;

  select * into v_upload
  from public.checkout_payment_uploads
  where id = p_upload_id and submission_key = v_key
  for update;

  if not found or v_upload.deleting or v_upload.expires_at <= clock_timestamp()
    or v_upload.slip_file_id is distinct from p_order->>'slip_file_id' then
    raise exception 'payment_upload_unavailable' using errcode = '23514';
  end if;

  -- Order, items and reservation consumption commit or roll back together.
  v_result := public.create_order_with_items(
    jsonb_set(p_order, '{slip_file_id}', to_jsonb(v_upload.slip_file_id)), p_items
  );
  delete from public.checkout_payment_uploads where id = v_upload.id;
  return v_result;
end;
$$;

create function public.claim_expired_checkout_payment_uploads()
returns table (id uuid, slip_file_id text)
language sql
security invoker
set search_path = public
as $$
  with candidates as (
    select u.id
    from public.checkout_payment_uploads u
    where u.cleanup_after <= now() and u.expires_at <= now()
    order by u.cleanup_after, u.id
    limit 32
    for update skip locked
  )
  update public.checkout_payment_uploads u
  -- Remain ineligible for finalization even if the Blob deletion fails.
  set deleting = true, cleanup_after = now() + interval '5 minutes'
  from candidates
  where u.id = candidates.id
  returning u.id, u.slip_file_id;
$$;

revoke all on function public.create_order_with_payment_upload(jsonb, jsonb, uuid),
  public.claim_expired_checkout_payment_uploads() from public, anon, authenticated, service_role;
grant execute on function public.create_order_with_payment_upload(jsonb, jsonb, uuid),
  public.claim_expired_checkout_payment_uploads() to service_role;
