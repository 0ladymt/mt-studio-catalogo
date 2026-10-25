create or replace function public.commerce_checkout_cart(p_user_id uuid, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cart_row public.shopping_carts;
  existing public.orders;
  new_order public.orders;
  cart_item record;
  price_row public.product_prices;
  item_id uuid;
  subtotal bigint := 0;
  item_count integer := 0;
begin
  perform public.commerce_assert_customer(p_user_id);
  select * into existing from public.orders where user_id = p_user_id and idempotency_key = p_request_id;
  if existing.id is not null then
    return jsonb_build_object('id', existing.id, 'status', existing.status, 'totalCents', existing.total_cents, 'currency', existing.currency, 'expiresAt', existing.expires_at);
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  select * into cart_row from public.shopping_carts where user_id = p_user_id for update;
  if cart_row.id is null then raise exception 'cart empty' using errcode = 'P0002'; end if;

  for cart_item in
    select i.*, p.name, p.status product_status, p.current_version_id, v.version_label, v.status version_status,
           v.available_from, v.available_until, c.status category_status
    from public.shopping_cart_items i
    join public.products p on p.id = i.product_id
    join public.product_versions v on v.id = i.product_version_id
    join public.product_categories c on c.id = p.category_id
    where i.cart_id = cart_row.id
    order by i.id
    for update of i, p, v
  loop
    item_count := item_count + 1;
    if cart_item.product_status <> 'published'
       or cart_item.category_status <> 'active'
       or cart_item.current_version_id <> cart_item.product_version_id
       or cart_item.version_status <> 'published'
       or (cart_item.available_from is not null and cart_item.available_from > timezone('utc', now()))
       or (cart_item.available_until is not null and cart_item.available_until <= timezone('utc', now())) then
      raise exception 'cart product unavailable' using errcode = '55000';
    end if;
    select * into price_row
    from public.product_prices
    where product_version_id = cart_item.product_version_id
      and status = 'active' and currency = 'BRL'
      and valid_from <= timezone('utc', now())
      and (valid_until is null or valid_until > timezone('utc', now()))
    order by valid_from desc limit 1 for share;
    if price_row.id is null then raise exception 'cart price unavailable' using errcode = '55000'; end if;
    if not exists (
      select 1 from public.product_files f
      where f.product_version_id = cart_item.product_version_id
        and f.status = 'active' and f.storage_status = 'ready' and f.verified_at is not null
    ) then raise exception 'cart delivery unavailable' using errcode = '55000'; end if;
    subtotal := subtotal + price_row.amount_cents;
  end loop;
  if item_count = 0 then raise exception 'cart empty' using errcode = 'P0002'; end if;

  insert into public.orders(user_id, idempotency_key, subtotal_cents, total_cents, expires_at)
  values (p_user_id, p_request_id, subtotal, subtotal, timezone('utc', now()) + interval '30 minutes')
  returning * into new_order;

  for cart_item in
    select i.*, p.name, v.version_label
    from public.shopping_cart_items i
    join public.products p on p.id = i.product_id
    join public.product_versions v on v.id = i.product_version_id
    where i.cart_id = cart_row.id
    order by i.id
  loop
    select * into price_row
    from public.product_prices
    where product_version_id = cart_item.product_version_id
      and status = 'active' and currency = 'BRL'
      and valid_from <= timezone('utc', now())
      and (valid_until is null or valid_until > timezone('utc', now()))
    order by valid_from desc limit 1;
    insert into public.order_items(order_id, product_id, product_version_id, product_name_snapshot, version_label_snapshot, unit_price_cents, line_total_cents)
    values (new_order.id, cart_item.product_id, cart_item.product_version_id, cart_item.name, cart_item.version_label, price_row.amount_cents, price_row.amount_cents)
    returning id into item_id;
    insert into public.order_item_files(order_item_id, product_file_id, display_name_snapshot, storage_key_snapshot, size_bytes_snapshot, checksum_sha256_snapshot)
    select item_id, f.id, f.display_name, f.storage_key, f.size_bytes, f.checksum_sha256
    from public.product_files f
    where f.product_version_id = cart_item.product_version_id
      and f.status = 'active' and f.storage_status = 'ready' and f.verified_at is not null
    order by f.sort_order, f.id;
    -- Lock only on the first sale. Re-selling a locked immutable version must not UPDATE it.
    update public.product_versions set locked_at = timezone('utc', now())
    where id = cart_item.product_version_id and locked_at is null;
    update public.product_prices set locked_at = timezone('utc', now())
    where id = price_row.id and locked_at is null;
  end loop;
  insert into public.order_events(order_id, actor_user_id, event_type, to_status, request_id, details)
  values (new_order.id, p_user_id, 'order_created', 'pending_payment', p_request_id, jsonb_build_object('totalCents', new_order.total_cents, 'currency', 'BRL'));
  delete from public.shopping_cart_items where cart_id = cart_row.id;
  return jsonb_build_object('id', new_order.id, 'status', new_order.status, 'totalCents', new_order.total_cents, 'currency', new_order.currency, 'expiresAt', new_order.expires_at);
end;
$$;

revoke all on function public.commerce_checkout_cart(uuid, uuid) from public, anon, authenticated;
grant execute on function public.commerce_checkout_cart(uuid, uuid) to service_role;
