create function public.admin_delete_draft_product(
  p_actor_user_id uuid,
  p_request_id uuid,
  p_product_id uuid
)
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text := public.require_catalog_writer(p_actor_user_id);
  before_row jsonb;
  result_row public.products;
begin
  select to_jsonb(product) into before_row
  from public.products as product
  where product.id = p_product_id;
  if before_row is null then
    raise exception 'product not found' using errcode = 'P0002';
  end if;
  if before_row ->> 'status' <> 'draft' then
    raise exception 'only draft products can be permanently deleted' using errcode = '55000';
  end if;
  if exists (select 1 from public.product_versions where product_id = p_product_id)
     or exists (select 1 from public.product_media where product_id = p_product_id)
     or exists (select 1 from public.media_uploads where product_id = p_product_id)
     or exists (select 1 from public.order_items where product_id = p_product_id)
     or exists (select 1 from public.shopping_cart_items where product_id = p_product_id) then
    raise exception 'product has commercial dependencies; archive it instead' using errcode = '55000';
  end if;

  delete from public.products
  where id = p_product_id and status = 'draft'
  returning * into result_row;
  if result_row.id is null then
    raise exception 'product could not be deleted' using errcode = '55000';
  end if;

  insert into public.admin_audit_log (
    actor_user_id, actor_role, action, entity_type, entity_id,
    request_id, outcome, before_data
  ) values (
    p_actor_user_id, actor_role, 'catalog.product_draft_deleted', 'product', result_row.id,
    p_request_id, 'succeeded', before_row
  );
  return result_row;
end;
$$;

revoke all on function public.admin_delete_draft_product(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_draft_product(uuid, uuid, uuid) to service_role;
