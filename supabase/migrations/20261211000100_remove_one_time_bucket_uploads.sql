-- Permanently remove the fixed-snapshot publication model.
delete from public.coolanas_bucket_shop_publications
where publication_type = 'one-time';

drop index if exists public.coolanas_shop_prevent_duplicate_snapshots;

alter table public.coolanas_bucket_shop_publications
  drop constraint if exists coolanas_shop_publication_snapshot_check,
  drop constraint if exists coolanas_bucket_shop_publications_publication_type_check;

alter table public.coolanas_bucket_shop_publications
  add constraint coolanas_bucket_shop_publications_publication_type_check
  check (publication_type = 'live');

alter table public.coolanas_bucket_shop_publications
  drop column if exists snapshot_id,
  drop column if exists content_hash;
