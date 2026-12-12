begin;
select plan(3);

-- The regression is represented by a second checkout after the version is locked.
select lives_ok($$select public.commerce_checkout_cart('c1000000-0000-4000-8000-000000000001','c7000000-0000-4000-8000-000000000009')$$,
  'a locked immutable version remains purchasable by another checkout');
select is((select count(*)::integer from public.orders), 2,
  'repeat sale creates a second order');
select is((select count(*)::integer from public.order_item_files), 2,
  'each repeat sale keeps its own file snapshot');

select * from finish();
rollback;
