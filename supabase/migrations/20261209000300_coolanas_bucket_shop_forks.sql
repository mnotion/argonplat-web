create table if not exists public.coolanas_bucket_shop_forks (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references public.coolanas_bucket_shop_publications(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint coolanas_bucket_shop_forks_unique unique (publication_id, owner_id)
);
create index if not exists coolanas_bucket_shop_forks_owner_created_idx
  on public.coolanas_bucket_shop_forks(owner_id, created_at desc);
alter table public.coolanas_bucket_shop_forks enable row level security;
revoke all on public.coolanas_bucket_shop_forks from anon, authenticated;
