begin;

create or replace function public.coolanas_account_stopwatch_claim_legacy_host(
  p_device_id text,
  p_platform text
)
returns table(claimed boolean, server_now timestamptz)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.coolanas_account_stopwatches%rowtype;
  v_now timestamptz := clock_timestamp();
  v_claimed boolean := false;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_device_id is null or length(p_device_id) not between 8 and 128 then
    raise exception 'Invalid device identifier';
  end if;
  if p_platform not in ('web','android') then raise exception 'Invalid device platform'; end if;

  insert into public.coolanas_timer_devices
    (user_id, device_id, platform, last_seen_at, updated_at)
  values (v_user_id, p_device_id, p_platform, v_now, v_now)
  on conflict (user_id, device_id) do update
    set platform = excluded.platform, last_seen_at = v_now, updated_at = v_now;

  insert into public.coolanas_account_stopwatches (user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  select s.* into v_row
  from public.coolanas_account_stopwatches s
  where s.user_id = v_user_id
  for update;

  if v_row.started_at is not null and v_row.controller_device_id is null then
    update public.coolanas_account_stopwatches s
    set controller_device_id = p_device_id,
        controller_platform = p_platform,
        controller_last_seen_at = v_now,
        controller_epoch = s.controller_epoch + 1,
        updated_at = v_now,
        updated_by = v_user_id,
        version = s.version + 1
    where s.user_id = v_user_id;
    v_claimed := true;
  end if;

  return query select v_claimed, v_now;
end;
$function$;

revoke all on function public.coolanas_account_stopwatch_claim_legacy_host(text,text)
  from public, anon, authenticated;
grant execute on function public.coolanas_account_stopwatch_claim_legacy_host(text,text)
  to authenticated;

commit;