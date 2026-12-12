create or replace function public.admin_set_product_test_classification(
  p_actor_user_id uuid,
  p_request_id uuid,
  p_product_id uuid,
  p_is_test boolean
)
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text := public.require_catalog_writer(p_actor_user_id);
  before_row public.products;
  result_row public.products;
begin
  select * into before_row from public.products where id = p_product_id for update;
  if before_row.id is null then raise exception 'product not found' using errcode = 'P0002'; end if;
  if before_row.status <> 'draft' then raise exception 'test classification requires draft' using errcode = '55000'; end if;
  if exists (select 1 from public.order_items where product_id = p_product_id) then raise exception 'product has commercial history' using errcode = '55000'; end if;
  update public.products set is_test = p_is_test, updated_at = now() where id = p_product_id returning * into result_row;
  insert into public.admin_audit_log(actor_user_id, actor_role, action, entity_type, entity_id, request_id, outcome, before_data, after_data)
  values (p_actor_user_id, actor_role, 'catalog.product_test_classification_changed', 'product', p_product_id, p_request_id, 'succeeded', to_jsonb(before_row), to_jsonb(result_row));
  return result_row;
end;
$$;

revoke all on function public.admin_set_product_test_classification(uuid, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_set_product_test_classification(uuid, uuid, uuid, boolean) to service_role;
