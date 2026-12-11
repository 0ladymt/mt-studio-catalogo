begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

select ok(
  (select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname='order_item_files'),
  'order_item_files keeps RLS enabled'
);
select ok(
  (select relforcerowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname='order_item_files'),
  'order_item_files keeps FORCE RLS enabled'
);
select ok(not has_table_privilege('anon','public.order_item_files','SELECT'),'anon cannot read delivery manifests');
select ok(not has_table_privilege('authenticated','public.order_item_files','SELECT'),'authenticated cannot read delivery manifests directly');

select ok(not has_column_privilege('authenticated','public.order_item_files','order_item_id','SELECT'),'authenticated cannot read order_item_id directly');
select ok(not has_column_privilege('authenticated','public.order_item_files','product_file_id','SELECT'),'authenticated cannot read product_file_id directly');
select ok(not has_column_privilege('authenticated','public.order_item_files','display_name_snapshot','SELECT'),'authenticated cannot read display name directly');
select ok(not has_column_privilege('authenticated','public.order_item_files','storage_key_snapshot','SELECT'),'authenticated cannot read storage key directly');
select ok(not has_column_privilege('authenticated','public.order_item_files','size_bytes_snapshot','SELECT'),'authenticated cannot read size directly');
select ok(not has_column_privilege('authenticated','public.order_item_files','checksum_sha256_snapshot','SELECT'),'authenticated cannot read checksum directly');

select ok(has_function_privilege('service_role','public.commerce_list_order_history(uuid)','EXECUTE'),'service_role retains order history RPC access');
select ok(has_function_privilege('service_role','public.commerce_authorize_download(uuid,uuid,uuid,uuid)','EXECUTE'),'service_role retains download authorization RPC access');
select ok(not has_function_privilege('authenticated','public.commerce_list_order_history(uuid)','EXECUTE'),'authenticated cannot invoke privileged history RPC directly');
select ok(not has_function_privilege('authenticated','public.commerce_authorize_download(uuid,uuid,uuid,uuid)','EXECUTE'),'authenticated cannot invoke privileged download RPC directly');
select ok(
  (select prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname='commerce_authorize_download'
   limit 1),
  'download authorization remains SECURITY DEFINER'
);

select * from finish();
rollback;
