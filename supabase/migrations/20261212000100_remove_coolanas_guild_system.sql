-- Permanently remove the Coolanas Guild feature.
drop table if exists public.coolanas_guild_messages cascade;
drop table if exists public.coolanas_guild_stopwatch cascade;
drop table if exists public.coolanas_guild_invitations cascade;
drop table if exists public.coolanas_guild_members cascade;
drop table if exists public.coolanas_guilds cascade;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname like 'coolanas_guild%'
  loop
    execute format('drop function if exists %s cascade', f.signature);
  end loop;
end
$$;
