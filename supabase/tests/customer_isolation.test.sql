begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

-- Two disposable customers and a complete, paid/pending order graph.
insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
('00000000-0000-0000-0000-000000000000','a1100000-0000-4000-8000-000000000001','authenticated','authenticated','isolation-a@example.invalid','x',now(),'{}','{}',now(),now()),
('00000000-0000-0000-0000-000000000000','a1100000-0000-4000-8000-000000000002','authenticated','authenticated','isolation-b@example.invalid','x',now(),'{}','{}',now(),now());
insert into public.product_categories(id,slug,name,status) values
('a1200000-0000-4000-8000-000000000001','isolation-category','Isolation category','active');
insert into public.products(id,category_id,slug,name,description,status) values
('a1300000-0000-4000-8000-000000000001','a1200000-0000-4000-8000-000000000001','isolation-product','Isolation product','Disposable','draft');
insert into public.product_versions(id,product_id,version_label,release_sequence,status,available_from) values
('a1400000-0000-4000-8000-000000000001','a1300000-0000-4000-8000-000000000001','1.0',1,'published',now()-interval '1 minute');
update public.products set status='published',current_version_id='a1400000-0000-4000-8000-000000000001',published_at=now()
where id='a1300000-0000-4000-8000-000000000001';
insert into public.product_files(id,product_version_id,display_name,storage_key,mime_type,size_bytes,checksum_sha256,status,storage_status,verified_at) values
('a1500000-0000-4000-8000-000000000001','a1400000-0000-4000-8000-000000000001','isolation.zip','private/final/isolation.zip','application/zip',1024,repeat('a',64),'active','ready',now());
insert into public.shopping_carts(id,user_id) values
('a1600000-0000-4000-8000-000000000001','a1100000-0000-4000-8000-000000000001'),
('a1600000-0000-4000-8000-000000000002','a1100000-0000-4000-8000-000000000002');
insert into public.shopping_cart_items(id,cart_id,product_id,product_version_id) values
('a1700000-0000-4000-8000-000000000001','a1600000-0000-4000-8000-000000000001','a1300000-0000-4000-8000-000000000001','a1400000-0000-4000-8000-000000000001'),
('a1700000-0000-4000-8000-000000000002','a1600000-0000-4000-8000-000000000002','a1300000-0000-4000-8000-000000000001','a1400000-0000-4000-8000-000000000001');
insert into public.orders(id,user_id,idempotency_key,status,subtotal_cents,total_cents,expires_at,paid_at) values
('a1800000-0000-4000-8000-000000000001','a1100000-0000-4000-8000-000000000001','a1900000-0000-4000-8000-000000000001','paid',1000,1000,now()+interval '1 hour',now()),
('a1800000-0000-4000-8000-000000000002','a1100000-0000-4000-8000-000000000002','a1900000-0000-4000-8000-000000000002','pending_payment',1000,1000,now()+interval '1 hour',null);
insert into public.order_items(id,order_id,product_id,product_version_id,product_name_snapshot,version_label_snapshot,unit_price_cents,line_total_cents) values
('a1a00000-0000-4000-8000-000000000001','a1800000-0000-4000-8000-000000000001','a1300000-0000-4000-8000-000000000001','a1400000-0000-4000-8000-000000000001','Isolation product','1.0',1000,1000),
('a1a00000-0000-4000-8000-000000000002','a1800000-0000-4000-8000-000000000002','a1300000-0000-4000-8000-000000000001','a1400000-0000-4000-8000-000000000001','Isolation product','1.0',1000,1000);
insert into public.order_item_files(id,order_item_id,product_file_id,display_name_snapshot,storage_key_snapshot,size_bytes_snapshot,checksum_sha256_snapshot) values
('a1b00000-0000-4000-8000-000000000001','a1a00000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000001','isolation.zip','private/final/isolation.zip',1024,repeat('a',64)),
('a1b00000-0000-4000-8000-000000000002','a1a00000-0000-4000-8000-000000000002','a1500000-0000-4000-8000-000000000001','isolation.zip','private/final/isolation.zip',1024,repeat('a',64));
insert into public.order_events(order_id,actor_user_id,event_type,to_status,request_id) values
('a1800000-0000-4000-8000-000000000001','a1100000-0000-4000-8000-000000000001','order_created','paid','a1c00000-0000-4000-8000-000000000001'),
('a1800000-0000-4000-8000-000000000002','a1100000-0000-4000-8000-000000000002','order_created','pending_payment','a1c00000-0000-4000-8000-000000000002');
insert into public.order_payments(id,order_id,idempotency_key,external_reference,status,amount_cents,expires_at) values
('a1d00000-0000-4000-8000-000000000001','a1800000-0000-4000-8000-000000000001','a1e00000-0000-4000-8000-000000000001','mt-site:a1800000-0000-4000-8000-000000000001','approved',1000,now()+interval '1 hour'),
('a1d00000-0000-4000-8000-000000000002','a1800000-0000-4000-8000-000000000002','a1e00000-0000-4000-8000-000000000002','mt-site:a1800000-0000-4000-8000-000000000002','pending',1000,now()+interval '1 hour');
insert into public.payment_events(payment_id,event_type,to_status,request_id) values
('a1d00000-0000-4000-8000-000000000001','provider_status_reconciled','approved','a1f00000-0000-4000-8000-000000000001'),
('a1d00000-0000-4000-8000-000000000002','provider_status_reconciled','pending','a1f00000-0000-4000-8000-000000000002');
insert into public.download_entitlements(id,user_id,order_id,order_item_id,order_item_file_id,product_id,product_version_id,product_file_id,display_name_snapshot,storage_key_snapshot,size_bytes_snapshot,checksum_sha256_snapshot) values
('a2100000-0000-4000-8000-000000000001','a1100000-0000-4000-8000-000000000001','a1800000-0000-4000-8000-000000000001','a1a00000-0000-4000-8000-000000000001','a1b00000-0000-4000-8000-000000000001','a1300000-0000-4000-8000-000000000001','a1400000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000001','isolation.zip','private/final/isolation.zip',1024,repeat('a',64)),
('a2100000-0000-4000-8000-000000000002','a1100000-0000-4000-8000-000000000002','a1800000-0000-4000-8000-000000000002','a1a00000-0000-4000-8000-000000000002','a1b00000-0000-4000-8000-000000000002','a1300000-0000-4000-8000-000000000001','a1400000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000001','isolation.zip','private/final/isolation.zip',1024,repeat('a',64));
insert into public.download_events(entitlement_id,order_id,user_id,event_type,request_id) values
('a2100000-0000-4000-8000-000000000001','a1800000-0000-4000-8000-000000000001','a1100000-0000-4000-8000-000000000001','entitlement_granted','a2300000-0000-4000-8000-000000000001'),
('a2100000-0000-4000-8000-000000000002','a1800000-0000-4000-8000-000000000002','a1100000-0000-4000-8000-000000000002','entitlement_granted','a2300000-0000-4000-8000-000000000002');

select ok((select relrowsecurity from pg_class where oid='public.orders'::regclass),'orders RLS enabled');
select ok((select relforcerowsecurity from pg_class where oid='public.orders'::regclass),'orders FORCE RLS enabled');
select ok(not has_table_privilege('anon','public.order_item_files','SELECT'),'anon cannot read file manifests');
select ok(not has_table_privilege('authenticated','public.order_item_files','SELECT'),'authenticated cannot read file manifests directly');
select ok(not has_column_privilege('authenticated','public.order_item_files','storage_key_snapshot','SELECT'),'storage key is not directly readable');
select ok(not has_column_privilege('authenticated','public.order_item_files','checksum_sha256_snapshot','SELECT'),'checksum is not directly readable');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a1100000-0000-4000-8000-000000000001',true);
select is((select count(*)::int from public.profiles),1,'A sees only own profile');
select is((select count(*)::int from public.profiles where user_id='a1100000-0000-4000-8000-000000000002'),0,'A cannot see B profile');
select is((select count(*)::int from public.shopping_carts),1,'A sees only own cart');
select is((select count(*)::int from public.shopping_cart_items),1,'A sees only own cart items');
select is((select count(*)::int from public.orders),1,'A sees only own orders');
select is((select count(*)::int from public.order_items),1,'A sees only own order items');
select is((select count(*)::int from public.order_events),1,'A sees only own order events');
select is((select count(*)::int from public.order_payments),1,'A sees only own payments');
select is((select count(*)::int from public.payment_events),1,'A sees only own payment events');
select is((select count(*)::int from public.download_entitlements),1,'A sees only own entitlements');
select is((select count(*)::int from public.download_events),1,'A sees only own download events');
select is((select count(*)::int from public.orders where user_id='a1100000-0000-4000-8000-000000000002'),0,'forged B user_id is filtered by RLS');
select is((select count(*)::int from public.orders where id='a1800000-0000-4000-8000-000000000002'),0,'forged B order id is filtered by RLS');
select throws_ok($$select * from public.order_item_files$$,'42501',null,'direct manifest access is denied even for own paid order');
select throws_ok($$select public.commerce_get_order('a1100000-0000-4000-8000-000000000001','a1800000-0000-4000-8000-000000000002')$$,'42501',null,'browser cannot invoke privileged order RPC');
select throws_ok($$select public.commerce_authorize_download('a1100000-0000-4000-8000-000000000001','a1800000-0000-4000-8000-000000000002','a2100000-0000-4000-8000-000000000002',gen_random_uuid())$$,'42501',null,'browser cannot invoke privileged download RPC');
select throws_ok($$insert into public.orders(user_id,idempotency_key,subtotal_cents,total_cents,expires_at) values('a1100000-0000-4000-8000-000000000001',gen_random_uuid(),1,1,now())$$,'42501',null,'browser cannot create orders');

select set_config('request.jwt.claim.sub','a1100000-0000-4000-8000-000000000002',true);
select is((select count(*)::int from public.orders),1,'B sees only own order');
select is((select count(*)::int from public.orders where id='a1800000-0000-4000-8000-000000000001'),0,'B cannot see A order');
select is((select count(*)::int from public.download_entitlements),1,'B sees only own entitlement');
select is((select count(*)::int from public.download_entitlements where order_id='a1800000-0000-4000-8000-000000000001'),0,'B cannot see A entitlement');

reset role;
set local role anon;
select throws_ok($$select * from public.profiles$$,'42501',null,'anon cannot read profiles');
select throws_ok($$select * from public.orders$$,'42501',null,'anon cannot read orders');
select throws_ok($$select public.commerce_get_cart('a1100000-0000-4000-8000-000000000001')$$,'42501',null,'anon cannot invoke customer RPC');

reset role;
set local role service_role;
select is((select count(*)::int from public.orders),2,'service role can inspect both fixture orders');
select is((select count(*)::int from public.order_item_files),2,'service role retains trusted manifest access');
select ok(has_function_privilege('service_role','public.commerce_list_order_history(uuid)','EXECUTE'),'service role can execute history RPC');
select ok(has_function_privilege('service_role','public.commerce_authorize_download(uuid,uuid,uuid,uuid)','EXECUTE'),'service role can execute download RPC');
select ok(not has_function_privilege('authenticated','public.commerce_list_order_history(uuid)','EXECUTE'),'authenticated cannot execute history RPC');
select ok(not has_function_privilege('authenticated','public.commerce_authorize_download(uuid,uuid,uuid,uuid)','EXECUTE'),'authenticated cannot execute download RPC');

select * from finish();
rollback;
