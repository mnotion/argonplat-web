create or replace function public.coolanas_account_stopwatch_action_at(
  p_action text,
  p_action_at timestamptz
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
  action_changed boolean
)
language plpgsql
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.coolanas_account_stopwatches%rowtype;
  v_server_now timestamptz;
  v_action_at timestamptz;
  v_previous_started_at timestamptz;
  v_action_changed boolean := false;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_action not in ('start', 'pause', 'reset') then
    raise exception 'Invalid stopwatch action';
  end if;

  if p_action_at is null then
    raise exception 'Stopwatch action timestamp is required';
  end if;

  insert into public.coolanas_account_stopwatches (user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  select s.*
    into v_row
  from public.coolanas_account_stopwatches s
  where s.user_id = v_user_id
  for update;

  if not found then
    raise exception 'Stopwatch terminal could not be initialised';
  end if;

  v_server_now := clock_timestamp();
  v_action_at := least(p_action_at, v_server_now);
  if p_action = 'pause' and v_row.started_at is not null then
    v_action_at := greatest(v_action_at, v_row.started_at);
  end if;

  v_previous_started_at := v_row.started_at;

  if p_action = 'start' then
    if v_row.started_at is null then
      update public.coolanas_account_stopwatches s
      set started_at = v_action_at,
          started_by = v_user_id,
          updated_at = v_action_at,
          updated_by = v_user_id,
          version = s.version + 1
      where s.user_id = v_user_id
      returning s.* into v_row;
      v_action_changed := true;
    end if;
  elsif p_action = 'pause' then
    if v_row.started_at is not null then
      update public.coolanas_account_stopwatches s
      set elapsed_ms = s.elapsed_ms +
            greatest(0, floor(extract(epoch from (v_action_at - s.started_at)) * 1000)::bigint),
          started_at = null,
          started_by = null,
          updated_at = v_action_at,
          updated_by = v_user_id,
          version = s.version + 1
      where s.user_id = v_user_id
      returning s.* into v_row;
      v_action_changed := true;
    end if;
  elsif p_action = 'reset' then
    if v_row.elapsed_ms <> 0 or v_row.started_at is not null then
      update public.coolanas_account_stopwatches s
      set elapsed_ms = 0,
          started_at = null,
          started_by = null,
          updated_at = v_action_at,
          updated_by = v_user_id,
          version = s.version + 1
      where s.user_id = v_user_id
      returning s.* into v_row;
      v_action_changed := true;
    end if;
  end if;

  return query
  select v_row.elapsed_ms,
         v_row.started_at,
         v_row.started_by,
         v_row.updated_at,
         v_row.updated_by,
         v_row.version,
         v_server_now,
         v_previous_started_at,
         v_action_changed;
end;
$function$;

revoke all on function public.coolanas_account_stopwatch_action_at(text, timestamptz) from public, anon;
grant execute on function public.coolanas_account_stopwatch_action_at(text, timestamptz) to authenticated;
