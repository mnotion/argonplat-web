alter table public.dashboard_feedback
  add column if not exists attachments text[] not null default '{}';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback-attachments', 'feedback-attachments', false, 3145728,
        array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
set public = false,
    file_size_limit = 3145728,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anonymous can upload feedback images" on storage.objects;
create policy "Anonymous can upload feedback images"
on storage.objects for insert to anon, authenticated
with check (
  bucket_id = 'feedback-attachments'
  and lower(storage.extension(name)) in ('jpg','jpeg','png','webp','gif')
  and (metadata->>'size')::bigint <= 3145728
);