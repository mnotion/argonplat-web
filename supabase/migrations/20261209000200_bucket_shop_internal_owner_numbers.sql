
-- Give each Bucket Shop owner record a stable internal-number key.
alter table public.coolanas_user_internal_ids
  add constraint coolanas_user_identity_pair_unique unique (user_id, internal_user_number);

alter table public.coolanas_bucket_identities
  add column if not exists owner_internal_number char(10);
update public.coolanas_bucket_identities b
set owner_internal_number = u.internal_user_number
from public.coolanas_user_internal_ids u
where u.user_id = b.owner_id and b.owner_internal_number is null;
alter table public.coolanas_bucket_identities alter column owner_internal_number set not null;
alter table public.coolanas_bucket_identities
  drop constraint if exists coolanas_bucket_identity_owner_number_fkey;
alter table public.coolanas_bucket_identities
  add constraint coolanas_bucket_identity_owner_number_fkey
  foreign key (owner_id, owner_internal_number)
  references public.coolanas_user_internal_ids(user_id, internal_user_number)
  on delete cascade;

create or replace function private.ensure_coolanas_bucket_identity(p_bucket_id uuid)
returns text language plpgsql volatile security definer
set search_path = pg_catalog, public, private
as $$
declare
  bucket_row record;
  root_id uuid;
  existing_bid text;
  candidate_bid text;
  owner_number char(10);
  attempt integer;
begin
  select id, owner_id, parent_id, item_type into bucket_row
  from public.coolanas_files where id = p_bucket_id;
  if not found or bucket_row.item_type <> 'folder' or bucket_row.parent_id is null then return null; end if;
  select root.id into root_id from public.coolanas_files root
  where root.id = bucket_row.parent_id and root.owner_id = bucket_row.owner_id
    and root.item_type = 'folder' and root.parent_id is null and root.name = 'exhibitions';
  if root_id is null then return null; end if;

  select internal_user_number into owner_number
  from public.coolanas_user_internal_ids where user_id = bucket_row.owner_id;
  if owner_number is null then
    perform private.ensure_coolanas_user_identity(bucket_row.owner_id);
    select internal_user_number into owner_number
    from public.coolanas_user_internal_ids where user_id = bucket_row.owner_id;
  end if;

  select bid into existing_bid from public.coolanas_bucket_identities where bucket_id = p_bucket_id;
  if existing_bid is not null then return existing_bid; end if;
  for attempt in 1..100 loop
    candidate_bid := private.generate_coolanas_token(6);
    begin
      insert into public.coolanas_bucket_identities(bucket_id, owner_id, owner_internal_number, bid)
      values (p_bucket_id, bucket_row.owner_id, owner_number, candidate_bid);
      return candidate_bid;
    exception when unique_violation then
      select bid into existing_bid from public.coolanas_bucket_identities where bucket_id = p_bucket_id;
      if existing_bid is not null then return existing_bid; end if;
    end;
  end loop;
  raise exception 'Could not allocate a unique bucket ID';
end;
$$;

create or replace function private.prevent_bucket_identity_change()
returns trigger language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if new.bucket_id is distinct from old.bucket_id
     or new.owner_id is distinct from old.owner_id
     or new.owner_internal_number is distinct from old.owner_internal_number
     or new.bid is distinct from old.bid then
    raise exception 'Bucket identity and ownership are locked';
  end if;
  return new;
end;
$$;

alter table public.coolanas_bucket_shop_publications
  add column if not exists owner_internal_number char(10);
update public.coolanas_bucket_shop_publications p
set owner_internal_number = u.internal_user_number
from public.coolanas_user_internal_ids u
where u.user_id = p.owner_id and p.owner_internal_number is null;
alter table public.coolanas_bucket_shop_publications alter column owner_internal_number set not null;
alter table public.coolanas_bucket_shop_publications
  drop constraint if exists coolanas_shop_publication_owner_number_fkey;
alter table public.coolanas_bucket_shop_publications
  add constraint coolanas_shop_publication_owner_number_fkey
  foreign key (owner_id, owner_internal_number)
  references public.coolanas_user_internal_ids(user_id, internal_user_number)
  on delete cascade;

create or replace function private.assign_shop_publication_internal_number()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare owner_number char(10);
begin
  select internal_user_number into owner_number
  from public.coolanas_user_internal_ids where user_id = new.owner_id;
  if owner_number is null then raise exception 'The account has no internal identity'; end if;
  new.owner_internal_number := owner_number;
  return new;
end;
$$;

create or replace function private.prevent_shop_publication_owner_change()
returns trigger language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if new.owner_id is distinct from old.owner_id
     or new.owner_internal_number is distinct from old.owner_internal_number
     or new.bid is distinct from old.bid
     or new.owner_uit is distinct from old.owner_uit then
    raise exception 'Shop publication ownership and identity are locked';
  end if;
  return new;
end;
$$;

drop trigger if exists coolanas_shop_publication_assign_internal_number on public.coolanas_bucket_shop_publications;
create trigger coolanas_shop_publication_assign_internal_number
before insert on public.coolanas_bucket_shop_publications
for each row execute function private.assign_shop_publication_internal_number();

drop trigger if exists coolanas_shop_publication_owner_is_immutable on public.coolanas_bucket_shop_publications;
create trigger coolanas_shop_publication_owner_is_immutable
before update on public.coolanas_bucket_shop_publications
for each row execute function private.prevent_shop_publication_owner_change();

revoke all on function private.ensure_coolanas_bucket_identity(uuid) from public, anon, authenticated;
revoke all on function private.prevent_bucket_identity_change() from public, anon, authenticated;
revoke all on function private.assign_shop_publication_internal_number() from public, anon, authenticated;
revoke all on function private.prevent_shop_publication_owner_change() from public, anon, authenticated;
