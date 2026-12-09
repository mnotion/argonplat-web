
create schema if not exists private;

create table if not exists public.coolanas_user_internal_ids (
  user_id uuid primary key references auth.users(id) on delete cascade,
  uit text collate "C" not null unique check (uit ~ '^[A-Za-z0-9]{6}$'),
  internal_user_number char(10) not null unique check (internal_user_number ~ '^[0-9]{10}$'),
  created_at timestamptz not null default now()
);
alter table public.coolanas_user_internal_ids enable row level security;
revoke all on public.coolanas_user_internal_ids from public, anon, authenticated;
grant all on public.coolanas_user_internal_ids to service_role;

create or replace function private.generate_coolanas_token(p_length integer)
returns text language plpgsql volatile security definer
set search_path = pg_catalog, extensions
as $$
declare
  alphabet constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  random_bytes bytea;
  output text := '';
  index_value integer;
  i integer;
begin
  if p_length < 1 or p_length > 32 then raise exception 'Invalid token length'; end if;
  random_bytes := extensions.gen_random_bytes(p_length);
  for i in 0..p_length - 1 loop
    index_value := (get_byte(random_bytes, i) % length(alphabet)) + 1;
    output := output || substr(alphabet, index_value, 1);
  end loop;
  return output;
end;
$$;

create or replace function private.ensure_coolanas_user_identity(p_user_id uuid)
returns text language plpgsql volatile security definer
set search_path = pg_catalog, public, private
as $$
declare
  existing_uit text;
  candidate_uit text;
  candidate_number text;
  attempt integer;
begin
  select uit into existing_uit from public.coolanas_user_internal_ids where user_id = p_user_id;
  if existing_uit is not null then return existing_uit; end if;

  for attempt in 1..100 loop
    candidate_uit := private.generate_coolanas_token(6);
    candidate_number := lpad(floor(random() * 10000000000)::bigint::text, 10, '0');
    begin
      insert into public.coolanas_user_internal_ids(user_id, uit, internal_user_number)
      values (p_user_id, candidate_uit, candidate_number);
      return candidate_uit;
    exception when unique_violation then
      select uit into existing_uit from public.coolanas_user_internal_ids where user_id = p_user_id;
      if existing_uit is not null then return existing_uit; end if;
    end;
  end loop;
  raise exception 'Could not allocate a unique Coolanas user identity';
end;
$$;

alter table public.profiles add column if not exists uit text collate "C";
update public.profiles
set uit = private.ensure_coolanas_user_identity(id)
where uit is null or uit = '';
create unique index if not exists profiles_uit_unique on public.profiles (uit collate "C");
alter table public.profiles alter column uit set not null;
alter table public.profiles drop constraint if exists profiles_uit_format_check;
alter table public.profiles add constraint profiles_uit_format_check check (uit ~ '^[A-Za-z0-9]{6}$');

create or replace function private.assign_profile_uit()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
begin
  new.uit := private.ensure_coolanas_user_identity(new.id);
  return new;
end;
$$;
drop trigger if exists coolanas_assign_profile_uit on public.profiles;
create trigger coolanas_assign_profile_uit
before insert on public.profiles for each row execute function private.assign_profile_uit();

create or replace function private.prevent_profile_uit_change()
returns trigger language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if new.uit is distinct from old.uit then
    raise exception 'The Coolanas UIT is permanent and cannot be changed';
  end if;
  return new;
end;
$$;
drop trigger if exists coolanas_uit_is_immutable on public.profiles;
create trigger coolanas_uit_is_immutable
before update of uit on public.profiles for each row execute function private.prevent_profile_uit_change();

create or replace function public.coolanas_lookup_uit_by_username(p_username text)
returns text language sql stable security definer
set search_path = pg_catalog, public
as $$
  select p.uit from public.profiles p
  where p.username is not null
    and pg_catalog.lower(p.username) = pg_catalog.lower(pg_catalog.btrim(p_username))
  limit 1;
$$;
revoke all on function public.coolanas_lookup_uit_by_username(text) from public, anon, authenticated;
grant execute on function public.coolanas_lookup_uit_by_username(text) to service_role;

-- Trigger and allocation functions are internal-only; ordinary clients cannot call them.
revoke all on function private.generate_coolanas_token(integer) from public, anon, authenticated;
revoke all on function private.ensure_coolanas_user_identity(uuid) from public, anon, authenticated;
revoke all on function private.assign_profile_uit() from public, anon, authenticated;
revoke all on function private.prevent_profile_uit_change() from public, anon, authenticated;
revoke all on function private.ensure_coolanas_bucket_identity(uuid) from public, anon, authenticated;
revoke all on function private.assign_coolanas_bucket_identity() from public, anon, authenticated;
revoke all on function private.prevent_bucket_identity_change() from public, anon, authenticated;
revoke all on function private.mark_live_shop_publications_source_deleted() from public, anon, authenticated;

create table if not exists public.coolanas_bucket_identities (
  bucket_id uuid primary key references public.coolanas_files(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  bid text collate "C" not null unique check (bid ~ '^[A-Za-z0-9]{6}$'),
  created_at timestamptz not null default now(),
  constraint coolanas_bucket_identity_owner_unique unique (bucket_id, owner_id)
);
alter table public.coolanas_bucket_identities enable row level security;
revoke all on public.coolanas_bucket_identities from public, anon, authenticated;
grant all on public.coolanas_bucket_identities to service_role;

create or replace function private.ensure_coolanas_bucket_identity(p_bucket_id uuid)
returns text language plpgsql volatile security definer
set search_path = pg_catalog, public, private
as $$
declare
  bucket_row record;
  root_id uuid;
  existing_bid text;
  candidate_bid text;
  attempt integer;
begin
  select id, owner_id, parent_id, item_type into bucket_row
  from public.coolanas_files where id = p_bucket_id;
  if not found or bucket_row.item_type <> 'folder' or bucket_row.parent_id is null then return null; end if;

  select root.id into root_id from public.coolanas_files root
  where root.id = bucket_row.parent_id and root.owner_id = bucket_row.owner_id
    and root.item_type = 'folder' and root.parent_id is null and root.name = 'exhibitions';
  if root_id is null then return null; end if;

  select bid into existing_bid from public.coolanas_bucket_identities where bucket_id = p_bucket_id;
  if existing_bid is not null then return existing_bid; end if;

  for attempt in 1..100 loop
    candidate_bid := private.generate_coolanas_token(6);
    begin
      insert into public.coolanas_bucket_identities(bucket_id, owner_id, bid)
      values (p_bucket_id, bucket_row.owner_id, candidate_bid);
      return candidate_bid;
    exception when unique_violation then
      select bid into existing_bid from public.coolanas_bucket_identities where bucket_id = p_bucket_id;
      if existing_bid is not null then return existing_bid; end if;
    end;
  end loop;
  raise exception 'Could not allocate a unique bucket ID';
end;
$$;

create or replace function private.assign_coolanas_bucket_identity()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
begin
  perform private.ensure_coolanas_bucket_identity(new.id);
  return new;
end;
$$;
drop trigger if exists coolanas_assign_bucket_identity on public.coolanas_files;
create trigger coolanas_assign_bucket_identity
after insert or update of parent_id, item_type on public.coolanas_files
for each row
when (new.item_type = 'folder' and new.parent_id is not null)
execute function private.assign_coolanas_bucket_identity();

do $$
declare bucket_row record;
begin
  for bucket_row in
    select bucket.id from public.coolanas_files bucket
    join public.coolanas_files root on root.id = bucket.parent_id and root.owner_id = bucket.owner_id
    where bucket.item_type = 'folder' and root.item_type = 'folder'
      and root.parent_id is null and root.name = 'exhibitions'
  loop
    perform private.ensure_coolanas_bucket_identity(bucket_row.id);
  end loop;
end;
$$;

create or replace function private.prevent_bucket_identity_change()
returns trigger language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if new.bucket_id is distinct from old.bucket_id
     or new.owner_id is distinct from old.owner_id
     or new.bid is distinct from old.bid then
    raise exception 'Bucket identity and ownership are locked';
  end if;
  return new;
end;
$$;
drop trigger if exists coolanas_bucket_identity_is_immutable on public.coolanas_bucket_identities;
create trigger coolanas_bucket_identity_is_immutable
before update on public.coolanas_bucket_identities
for each row execute function private.prevent_bucket_identity_change();

create table if not exists public.coolanas_bucket_shop_publications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  bucket_id uuid references public.coolanas_files(id) on delete set null,
  bid text collate "C" not null check (bid ~ '^[A-Za-z0-9]{6}$'),
  publication_type text not null check (publication_type in ('live', 'one-time')),
  snapshot_id char(20) unique,
  content_hash text,
  bucket_name text not null,
  owner_username text not null,
  owner_uit text collate "C" not null check (owner_uit ~ '^[A-Za-z0-9]{6}$'),
  storage_prefix text not null unique,
  status text not null default 'published'
    check (status in ('published', 'source_deleted', 'unpublished')),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coolanas_shop_publication_snapshot_check check (
    (publication_type = 'live' and snapshot_id is null and content_hash is null)
    or
    (publication_type = 'one-time' and snapshot_id ~ '^[0-9]{20}$' and content_hash ~ '^[0-9a-f]{64}$')
  )
);
create unique index if not exists coolanas_shop_one_live_publication_per_bucket
  on public.coolanas_bucket_shop_publications(owner_id, bucket_id)
  where publication_type = 'live' and status = 'published';
create unique index if not exists coolanas_shop_prevent_duplicate_snapshots
  on public.coolanas_bucket_shop_publications(owner_id, content_hash)
  where publication_type = 'one-time' and status = 'published' and content_hash is not null;
create index if not exists coolanas_shop_publications_catalog_idx
  on public.coolanas_bucket_shop_publications(status, created_at desc);

alter table public.coolanas_bucket_shop_publications enable row level security;
revoke all on public.coolanas_bucket_shop_publications from public, anon, authenticated;
grant all on public.coolanas_bucket_shop_publications to service_role;

create or replace function private.mark_live_shop_publications_source_deleted()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  update public.coolanas_bucket_shop_publications
  set status = 'source_deleted', updated_at = now()
  where bucket_id = old.id and publication_type = 'live' and status = 'published';
  return old;
end;
$$;
drop trigger if exists coolanas_mark_live_shop_source_deleted on public.coolanas_files;
create trigger coolanas_mark_live_shop_source_deleted
before delete on public.coolanas_files
for each row execute function private.mark_live_shop_publications_source_deleted();
