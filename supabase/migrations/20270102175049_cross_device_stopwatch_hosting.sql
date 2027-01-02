begin;

alter table public.coolanas_account_stopwatches
  add column if not exists controller_device_id text,
  add column if not exists controller_platform text,
  add column if not exists controller_last_seen_at timestamptz,
  add column if not exists controller_epoch bigint not null default 0,
  add column if not exists active_session_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.coolanas_account_stopwatches'::regclass
      and conname = 'coolanas_account_stopwatches_controller_platform_check'
  ) then
    alter table public.coolanas_account_stopwatches
      add constraint coolanas_account_stopwatches_controller_platform_check
      check (controller_platform is null or controller_platform in ('web','android'));
  end if;
end $$;

create table if not exists public.coolanas_timer_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (length(device_id) between 8 and 128),
  platform text not null check (platform in ('web','android')),
  push_token text,
  last_seen_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, device_id),
  check (push_token is null or length(push_token) <= 4096)
);
alter table public.coolanas_timer_devices enable row level security;
revoke all on public.coolanas_timer_devices from public, anon, authenticated, service_role;

create table if not exists public.coolanas_timer_commands (
  user_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null,
  device_id text not null,
  platform text not null check (platform in ('web','android')),
  action text not null check (action in ('start','pause','reset')),
  action_at timestamptz not null,
  subject text,
  result_version bigint not null default 0,
  accepted boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, operation_id)
);
alter table public.coolanas_timer_commands enable row level security;
revoke all on public.coolanas_timer_commands from public, anon, authenticated, service_role;

create or replace function public.coolanas_timer_register_device(
  p_device_id text,
  p_platform text,
  p_push_token text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_device_id is null or length(p_device_id) not between 8 and 128 then
    raise exception 'Invalid device identifier';
  end if;
  if p_platform not in ('web','android') then raise exception 'Invalid device platform'; end if;
  if p_push_token is not null and length(p_push_token) > 4096 then
    raise exception 'Invalid notification token';
  end if;

  insert into public.coolanas_timer_devices
    (user_id, device_id, platform, push_token, last_seen_at, updated_at)
  values
    (v_user_id, p_device_id, p_platform, p_push_token, clock_timestamp(), clock_timestamp())
  on conflict (user_id, device_id) do update
    set platform = excluded.platform,
        push_token = coalesce(excluded.push_token, public.coolanas_timer_devices.push_token),
        last_seen_at = clock_timestamp(),
        updated_at = clock_timestamp();

  return true;
end;
$function$;

create or replace function public.coolanas_account_stopwatch_state()
returns table (
  elapsed_ms bigint,
  started_at timestamptz,
  started_by uuid,
  updated_at timestamptz,
  updated_by uuid,
  version bigint,
  server_now timestamptz,
  previous_started_at timestamptz,
  action_changed boolean,
  controller_device_id text,
  controller_platform text,
  controller_last_seen_at timestamptz,
  controller_epoch bigint,
  active_session_id uuid,
  controller_disconnected boolean
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.coolanas_account_stopwatches%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  insert into public.coolanas_account_stopwatches (user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  select s.* into v_row
  from public.coolanas_account_stopwatches s
  where s.user_id = v_user_id
  for update;

  return query
  select v_row.elapsed_ms,
         v_row.started_at,
         v_row.started_by,
         v_row.updated_at,
         v_row.updated_by,
         v_row.version,
         v_now,
         null::timestamptz,
         false,
         v_row.controller_device_id,
         v_row.controller_platform,
         v_row.controller_last_seen_at,
         v_row.controller_epoch,
         v_row.active_session_id,
         (v_row.started_at is not null
          and v_row.controller_device_id is not null
          and v_row.controller_last_seen_at is not null
          and v_row.controller_last_seen_at < v_now - interval '60 seconds');
end;
$function$;

create or replace function public.coolanas_account_stopwatch_command(
  p_action text,
  p_device_id text,
  p_platform text,
  p_operation_id uuid,
  p_action_at timestamptz,
  p_subject text default null
)
returns table (
  elapsed_ms bigint,
  started_at timestamptz,
  started_by uuid,
  updated_at timestamptz,
  updated_by uuid,
  version bigint,
  server_now timestamptz,
  previous_started_at timestamptz,
  action_changed boolean,
  controller_device_id text,
  controller_platform text,
  controller_last_seen_at timestamptz,
  controller_epoch bigint,
  active_session_id uuid,
  controller_disconnected boolean
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.coolanas_account_stopwatches%rowtype;
  v_now timestamptz := clock_timestamp();
  v_action_at timestamptz;
  v_previous_started_at timestamptz;
  v_changed boolean := false;
  v_duplicate boolean := false;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_action not in ('start','pause','reset') then raise exception 'Invalid stopwatch action'; end if;
  if p_device_id is null or length(p_device_id) not between 8 and 128 then raise exception 'Invalid device identifier'; end if;
  if p_platform not in ('web','android') then raise exception 'Invalid device platform'; end if;
  if p_operation_id is null then raise exception 'Operation identifier is required'; end if;
  if p_action_at is null or p_action_at < v_now - interval '45 days' or p_action_at > v_now + interval '60 seconds' then
    raise exception 'Invalid stopwatch action timestamp';
  end if;
  if p_subject is not null and length(p_subject) > 80 then raise exception 'Invalid subject'; end if;

  insert into public.coolanas_timer_devices
    (user_id, device_id, platform, last_seen_at, updated_at)
  values (v_user_id, p_device_id, p_platform, v_now, v_now)
  on conflict (user_id, device_id) do update
    set platform = excluded.platform,
        last_seen_at = v_now,
        updated_at = v_now;

  insert into public.coolanas_account_stopwatches (user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  select s.* into v_row
  from public.coolanas_account_stopwatches s
  where s.user_id = v_user_id
  for update;

  v_previous_started_at := v_row.started_at;
  v_action_at := least(p_action_at, v_now);

  select exists (
    select 1 from public.coolanas_timer_commands c
    where c.user_id = v_user_id and c.operation_id = p_operation_id
  ) into v_duplicate;

  if not v_duplicate and v_action_at >= v_row.updated_at then
    if p_action = 'start' then
      if v_row.started_at is null then
        update public.coolanas_account_stopwatches s
        set started_at = v_action_at,
            started_by = v_user_id,
            controller_device_id = p_device_id,
            controller_platform = p_platform,
            controller_last_seen_at = v_now,
            controller_epoch = s.controller_epoch + 1,
            active_session_id = coalesce(s.active_session_id, extensions.uuid_generate_v4()),
            updated_at = v_action_at,
            updated_by = v_user_id,
            version = s.version + 1
        where s.user_id = v_user_id
        returning s.* into v_row;
        v_changed := true;
      end if;
    elsif p_action = 'pause' then
      if v_row.started_at is not null then
        update public.coolanas_account_stopwatches s
        set elapsed_ms = s.elapsed_ms +
              greatest(0, floor(extract(epoch from (v_action_at - s.started_at)) * 1000)::bigint),
            started_at = null,
            started_by = null,
            controller_device_id = null,
            controller_platform = null,
            controller_last_seen_at = null,
            controller_epoch = s.controller_epoch + 1,
            updated_at = v_action_at,
            updated_by = v_user_id,
            version = s.version + 1
        where s.user_id = v_user_id
        returning s.* into v_row;
        v_changed := true;
      end if;
    elsif p_action = 'reset' then
      if v_row.elapsed_ms <> 0 or v_row.started_at is not null then
        update public.coolanas_account_stopwatches s
        set elapsed_ms = 0,
            started_at = null,
            started_by = null,
            controller_device_id = null,
            controller_platform = null,
            controller_last_seen_at = null,
            controller_epoch = s.controller_epoch + 1,
            active_session_id = null,
            updated_at = v_action_at,
            updated_by = v_user_id,
            version = s.version + 1
        where s.user_id = v_user_id
        returning s.* into v_row;
        v_changed := true;
      end if;
    end if;
  end if;

  insert into public.coolanas_timer_commands
    (user_id, operation_id, device_id, platform, action, action_at, subject, result_version, accepted, created_at)
  values
    (v_user_id, p_operation_id, p_device_id, p_platform, p_action, v_action_at, p_subject,
     v_row.version, v_changed, v_now)
  on conflict (user_id, operation_id) do nothing;

  return query
  select v_row.elapsed_ms,
         v_row.started_at,
         v_row.started_by,
         v_row.updated_at,
         v_row.updated_by,
         v_row.version,
         v_now,
         v_previous_started_at,
         v_changed,
         v_row.controller_device_id,
         v_row.controller_platform,
         v_row.controller_last_seen_at,
         v_row.controller_epoch,
         v_row.active_session_id,
         (v_row.started_at is not null
          and v_row.controller_device_id is not null
          and v_row.controller_last_seen_at is not null
          and v_row.controller_last_seen_at < v_now - interval '60 seconds');
end;
$function$;

create or replace function public.coolanas_account_stopwatch_heartbeat(p_device_id text, p_platform text)
returns table(accepted boolean, server_now timestamptz)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_accepted boolean := false;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_device_id is null or length(p_device_id) not between 8 and 128 then raise exception 'Invalid device identifier'; end if;
  if p_platform not in ('web','android') then raise exception 'Invalid device platform'; end if;

  update public.coolanas_timer_devices d
  set last_seen_at = v_now, updated_at = v_now, platform = p_platform
  where d.user_id = v_user_id and d.device_id = p_device_id;

  update public.coolanas_account_stopwatches s
  set controller_last_seen_at = v_now
  where s.user_id = v_user_id
    and s.started_at is not null
    and s.controller_device_id = p_device_id
    and s.controller_platform = p_platform;

  v_accepted := found;
  return query select v_accepted, v_now;
end;
$function$;

revoke all on function public.coolanas_timer_register_device(text,text,text) from public, anon, authenticated;
revoke all on function public.coolanas_account_stopwatch_state() from public, anon, authenticated;
revoke all on function public.coolanas_account_stopwatch_command(text,text,text,uuid,timestamptz,text) from public, anon, authenticated;
revoke all on function public.coolanas_account_stopwatch_heartbeat(text,text) from public, anon, authenticated;
grant execute on function public.coolanas_timer_register_device(text,text,text) to authenticated;
grant execute on function public.coolanas_account_stopwatch_state() to authenticated;
grant execute on function public.coolanas_account_stopwatch_command(text,text,text,uuid,timestamptz,text) to authenticated;
grant execute on function public.coolanas_account_stopwatch_heartbeat(text,text) to authenticated;

commit;
