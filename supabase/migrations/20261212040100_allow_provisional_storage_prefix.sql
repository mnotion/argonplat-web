alter table public.coolanas_user_storage_prefixes
  drop constraint if exists coolanas_user_storage_prefixes_prefix_check;

alter table public.coolanas_user_storage_prefixes
  add constraint coolanas_user_storage_prefixes_prefix_check
  check (
    storage_prefix like 'userdata/%'
    and (
      storage_prefix = 'userdata/' || user_id::text
      or right(storage_prefix, 37) = '_' || user_id::text
    )
    and position('/' in substring(storage_prefix from 10)) = 0
  );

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
     or not (
       p_initial_prefix = 'userdata/' || v_user_id::text
       or right(p_initial_prefix, 37) = '_' || v_user_id::text
     )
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
