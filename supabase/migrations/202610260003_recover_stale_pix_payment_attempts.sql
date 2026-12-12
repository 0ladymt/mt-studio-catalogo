create or replace function public.commerce_prepare_pix_payment(
  p_user_id uuid,
  p_order_id uuid,
  p_request_id uuid,
  p_expires_at timestamptz
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  p public.order_payments;
begin
  perform public.commerce_assert_customer(p_user_id);
  perform pg_advisory_xact_lock(hashtextextended(p_order_id::text, 0));

  select * into o
    from public.orders
   where id = p_order_id and user_id = p_user_id
   for update;
  if o.id is null then raise exception 'order unavailable' using errcode = 'P0002'; end if;
  if o.status <> 'pending_payment' then raise exception 'order not payable' using errcode = '55000'; end if;

  select * into p
    from public.order_payments
   where order_id = o.id and idempotency_key = p_request_id;
  if p.id is not null then return to_jsonb(p); end if;

  -- A process can crash after reserving a row and before recording the provider
  -- charge. Only that recoverable shape may be retired automatically, and only
  -- after a grace period. Recent attempts and provider-backed payments remain
  -- protected by the one-open-payment invariant.
  select * into p
    from public.order_payments
   where order_id = o.id
     and status = 'creating'
     and provider_payment_id is null
   for update;
  if p.id is not null then
    if p.updated_at > timezone('utc', now()) - interval '5 minutes' then
      raise exception 'payment already active' using errcode = '23505';
    end if;
    update public.order_payments
       set idempotency_key = p_request_id,
           status = 'creating',
           provider_payment_id = null,
           qr_code = null,
           qr_code_base64 = null,
           ticket_url = null,
           expires_at = p_expires_at,
           provider_status_detail = 'stale_creation_recovered',
           updated_at = timezone('utc', now())
     where id = p.id
     returning * into p;
    insert into public.payment_events(payment_id,event_type,from_status,to_status,request_id,details)
    values(p.id,'payment_created','creating','creating',p_request_id,jsonb_build_object('recovered',true));
    return to_jsonb(p);
  end if;

  if exists (
    select 1 from public.order_payments x
     where x.order_id = o.id and x.status in ('creating','pending','in_process')
  ) then
    raise exception 'payment already active' using errcode = '23505';
  end if;

  insert into public.order_payments(order_id,idempotency_key,external_reference,amount_cents,expires_at)
  values(o.id,p_request_id,'mt-site:' || o.id::text,o.total_cents,p_expires_at)
  returning * into p;
  insert into public.payment_events(payment_id,event_type,to_status,request_id)
  values(p.id,'payment_created','creating',p_request_id);
  return to_jsonb(p);
end;
$$;

revoke all on function public.commerce_prepare_pix_payment(uuid,uuid,uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.commerce_prepare_pix_payment(uuid,uuid,uuid,timestamptz) to service_role;
