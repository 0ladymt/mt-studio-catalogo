-- Delivery manifests are an internal snapshot consumed by trusted RPCs.
-- Customers receive the allow-listed history/download response from the BFF,
-- never direct table access to storage keys or checksums.
revoke select on table public.order_item_files from authenticated;

comment on table public.order_item_files is
  'Immutable delivery manifest. Direct customer table reads are revoked; use the authenticated BFF RPCs.';
