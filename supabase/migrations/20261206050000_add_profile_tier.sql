-- Store each account's UK education tier on its profile.
alter table public.profiles
  add column if not exists tier text;

alter table public.profiles
  drop constraint if exists profiles_tier_check;

alter table public.profiles
  add constraint profiles_tier_check
  check (tier is null or tier in (
    'Key Stage 2',
    'Key Stage 3',
    'Key Stage 4',
    'Key Stage 5'
  ));
