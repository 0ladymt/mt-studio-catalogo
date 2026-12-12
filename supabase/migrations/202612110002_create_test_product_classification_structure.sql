-- Production-safe structural migration.
-- Local fixture classification is intentionally kept outside migrations.
alter table public.products
  add column if not exists is_test boolean not null default false;

create index if not exists products_public_catalog_idx
  on public.products(status, is_test, featured, name);

create or replace function public.commerce_reject_test_product_cart()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.products p where p.id=new.product_id and p.is_test) then
    raise exception 'test product unavailable' using errcode='55000';
  end if;
  return new;
end; $$;

drop trigger if exists commerce_reject_test_product_cart on public.shopping_cart_items;
create trigger commerce_reject_test_product_cart
before insert on public.shopping_cart_items
for each row execute function public.commerce_reject_test_product_cart();

create or replace function public.commerce_reject_test_product_order()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.products p where p.id=new.product_id and p.is_test) then
    raise exception 'test product unavailable' using errcode='55000';
  end if;
  return new;
end; $$;

drop trigger if exists commerce_reject_test_product_order on public.order_items;
create trigger commerce_reject_test_product_order
before insert on public.order_items
for each row execute function public.commerce_reject_test_product_order();

revoke all on function public.commerce_reject_test_product_cart() from public, anon, authenticated;
revoke all on function public.commerce_reject_test_product_order() from public, anon, authenticated;
grant execute on function public.commerce_reject_test_product_cart() to service_role;
grant execute on function public.commerce_reject_test_product_order() to service_role;
