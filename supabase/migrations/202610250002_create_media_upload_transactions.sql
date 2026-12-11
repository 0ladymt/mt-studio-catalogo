create table if not exists public.media_uploads (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  object_key text not null,
  mime_type text not null,
  expected_size_bytes bigint not null check (expected_size_bytes > 0 and expected_size_bytes <= 52428800),
  expected_checksum_sha256 text not null check (expected_checksum_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'initiated' check (status in ('initiated','verified','failed','expired')),
  expires_at timestamptz not null,
  initiated_by uuid not null references auth.users(id),
  request_id uuid not null unique,
  observed_size_bytes bigint,
  observed_checksum_sha256 text,
  observed_content_type text,
  media_id uuid references public.product_media(id) on delete set null,
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.media_uploads enable row level security;
alter table public.media_uploads force row level security;
create index if not exists media_uploads_product_status_idx on public.media_uploads(product_id,status);
create index if not exists media_uploads_expiry_idx on public.media_uploads(expires_at) where status='initiated';
revoke all on public.media_uploads from anon, authenticated;
grant all on public.media_uploads to service_role;

create or replace function public.admin_begin_media_upload(p_actor_user_id uuid,p_request_id uuid,p_product_id uuid,p_object_key text,p_mime_type text,p_size_bytes bigint,p_checksum_sha256 text,p_expires_at timestamptz)
returns public.media_uploads language plpgsql security definer set search_path = '' as $$
declare r public.media_uploads; expected_prefix text;
begin
  perform public.require_catalog_writer(p_actor_user_id);
  expected_prefix := 'products/'||p_product_id::text||'/media/';
  if p_object_key not like expected_prefix||'%' or p_object_key like '%..%' then raise exception 'invalid_media_object_key'; end if;
  if p_mime_type not in ('image/jpeg','image/png','image/webp','image/avif') then raise exception 'invalid_media_mime'; end if;
  insert into public.media_uploads(product_id,object_key,mime_type,expected_size_bytes,expected_checksum_sha256,expires_at,initiated_by,request_id)
  values(p_product_id,p_object_key,lower(p_mime_type),p_size_bytes,lower(p_checksum_sha256),p_expires_at,p_actor_user_id,p_request_id)
  on conflict(request_id) do update set updated_at=now() returning * into r;
  return r;
end $$;

create or replace function public.admin_confirm_media_upload(p_actor_user_id uuid,p_request_id uuid,p_upload_id uuid,p_observed_size_bytes bigint,p_observed_checksum_sha256 text,p_observed_content_type text,p_exists boolean,p_integrity text)
returns public.media_uploads language plpgsql security definer set search_path = '' as $$
declare r public.media_uploads;
begin
  perform public.require_catalog_writer(p_actor_user_id);
  select * into r from public.media_uploads where id=p_upload_id for update;
  if r.id is null then raise exception 'media_upload_not_found'; end if;
  if r.expires_at < now() then raise exception 'media_upload_expired'; end if;
  if not p_exists or p_integrity <> 'trusted_full_object' or p_observed_size_bytes <> r.expected_size_bytes or lower(coalesce(p_observed_checksum_sha256,'')) <> r.expected_checksum_sha256 or (p_observed_content_type is not null and lower(p_observed_content_type) <> r.mime_type) then raise exception 'media_integrity_mismatch'; end if;
  update public.media_uploads set status='verified',observed_size_bytes=p_observed_size_bytes,observed_checksum_sha256=lower(p_observed_checksum_sha256),observed_content_type=lower(p_observed_content_type),verified_at=now(),updated_at=now() where id=p_upload_id returning * into r;
  return r;
end $$;

create or replace function public.admin_register_verified_media_upload(p_actor_user_id uuid,p_request_id uuid,p_upload_id uuid,p_media_type text,p_alt_text text,p_sort_order integer)
returns public.product_media language plpgsql security definer set search_path = '' as $$
declare u public.media_uploads; m public.product_media;
begin
  perform public.require_catalog_writer(p_actor_user_id);
  select * into u from public.media_uploads where id=p_upload_id for update;
  if u.status <> 'verified' then raise exception 'media_upload_not_verified'; end if;
  if u.media_id is not null then select * into m from public.product_media where id=u.media_id; return m; end if;
  insert into public.product_media(product_id,media_type,storage_key,alt_text,sort_order,status) values(u.product_id,p_media_type,u.object_key,p_alt_text,p_sort_order,'active') returning * into m;
  update public.media_uploads set media_id=m.id,updated_at=now() where id=u.id;
  insert into public.admin_audit_log(actor_user_id,actor_role,action,entity_type,entity_id,request_id,outcome,after_data)
  values(p_actor_user_id,public.require_catalog_writer(p_actor_user_id),'catalog.media_upload_registered','product_media',m.id,p_request_id,'succeeded',to_jsonb(m));
  return m;
end $$;
revoke all on function public.admin_begin_media_upload(uuid,uuid,uuid,text,text,bigint,text,timestamptz) from public, anon, authenticated;
revoke all on function public.admin_confirm_media_upload(uuid,uuid,uuid,bigint,text,text,boolean,text) from public, anon, authenticated;
revoke all on function public.admin_register_verified_media_upload(uuid,uuid,uuid,text,text,integer) from public, anon, authenticated;
grant execute on function public.admin_begin_media_upload(uuid,uuid,uuid,text,text,bigint,text,timestamptz) to service_role;
grant execute on function public.admin_confirm_media_upload(uuid,uuid,uuid,bigint,text,text,boolean,text) to service_role;
grant execute on function public.admin_register_verified_media_upload(uuid,uuid,uuid,text,text,integer) to service_role;
