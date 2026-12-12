drop policy if exists "Anyone can read bulletin attachments" on storage.objects;
create policy "Anyone can read bulletin attachments"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'feedback-attachments');
