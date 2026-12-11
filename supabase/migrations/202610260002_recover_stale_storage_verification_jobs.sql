create or replace function public.admin_recover_stale_storage_verification_job(
  p_actor_user_id uuid, p_request_id uuid, p_job_id uuid
) returns public.storage_verification_jobs
language plpgsql security definer set search_path = '' as $$
declare result_row public.storage_verification_jobs; actor_role text;
begin
  actor_role := public.require_catalog_writer(p_actor_user_id);
  select * into result_row from public.storage_verification_jobs where id=p_job_id for update;
  if not found then raise exception 'verification job not found' using errcode='P0002'; end if;
  if result_row.status='completed' then return result_row; end if;
  if result_row.status='verifying' and (result_row.lease_expires_at is null or result_row.lease_expires_at>now()) then
    raise exception 'verification job still leased' using errcode='55P03';
  end if;
  if result_row.status not in ('verifying','failed') then raise exception 'verification job is not recoverable' using errcode='55000'; end if;
  update public.storage_verification_jobs set status='pending',attempts=0,lease_owner=null,lease_expires_at=null,heartbeat_at=null,completed_at=null,failure_code=null,updated_at=now() where id=result_row.id returning * into result_row;
  insert into public.admin_audit_log(actor_user_id,actor_role,action,entity_type,entity_id,request_id,outcome,after_data)
    values(p_actor_user_id,actor_role,'catalog.storage_verification_recovered','product_file',result_row.storage_upload_id,p_request_id,'succeeded',jsonb_build_object('job_id',result_row.id));
  return result_row;
end;
$$;
revoke all on function public.admin_recover_stale_storage_verification_job(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.admin_recover_stale_storage_verification_job(uuid,uuid,uuid) to service_role;
