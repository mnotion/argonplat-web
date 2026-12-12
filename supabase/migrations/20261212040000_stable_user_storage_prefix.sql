create table if not exists public.coolanas_user_storage_prefixes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  storage_prefix text not null unique,
  created_at timestamptz not null default now(),
  constraint coolanas_user_storage_prefixes_prefix_check
    check (
      storage_prefix like 'userdata/%'
      and right(storage_prefix, 37) = '_' || user_id::text
      and position('/' in substring(storage_prefix from 10)) = 0
    )
);

alter table public.coolanas_user_storage_prefixes enable row level security;
revoke all on public.coolanas_user_storage_prefixes from anon, authenticated;
grant all on public.coolanas_user_storage_prefixes to service_role;

create or replace function public.coolanas_get_storage_prefix(p_initial_prefix text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_prefix text;
begin
  if v_user_id is null then
    raise exception 'Sign-in required.';
  end if;

  if p_initial_prefix is null
     or p_initial_prefix not like 'userdata/%'
     or right(p_initial_prefix, 37) <> '_' || v_user_id::text
     or position('/' in substring(p_initial_prefix from 10)) > 0 then
    raise exception 'Invalid storage prefix.';
  end if;

  insert into public.coolanas_user_storage_prefixes(user_id, storage_prefix)
  values (v_user_id, p_initial_prefix)
  on conflict (user_id) do nothing;

  select storage_prefix into v_prefix
  from public.coolanas_user_storage_prefixes
  where user_id = v_user_id;

  return v_prefix;
end;
$$;

revoke all on function public.coolanas_get_storage_prefix(text) from public, anon;
grant execute on function public.coolanas_get_storage_prefix(text) to authenticated;
