alter table public.dashboard_feedback
  add column if not exists display_name text;

alter table public.dashboard_feedback
  drop constraint if exists dashboard_feedback_category_check;

alter table public.dashboard_feedback
  add constraint dashboard_feedback_category_check
  check (category in ('criticism', 'bug_report', 'developer'));

alter table public.dashboard_feedback
  drop constraint if exists dashboard_feedback_display_name_check;

alter table public.dashboard_feedback
  add constraint dashboard_feedback_display_name_check
  check (display_name is null or char_length(btrim(display_name)) between 1 and 40);

revoke all on public.dashboard_feedback from public, anon, authenticated;
grant insert, select on public.dashboard_feedback to anon, authenticated;

drop policy if exists "Anyone can read public bulletin messages" on public.dashboard_feedback;
create policy "Anyone can read public bulletin messages"
on public.dashboard_feedback
for select
to anon, authenticated
using (true);

drop policy if exists "Anyone can submit anonymous dashboard feedback" on public.dashboard_feedback;
create policy "Anyone can submit anonymous dashboard feedback"
on public.dashboard_feedback
for insert
to anon, authenticated
with check (
  category in ('criticism', 'bug_report')
  and char_length(btrim(message)) between 5 and 3000
  and (display_name is null or char_length(btrim(display_name)) between 1 and 40)
);

create index if not exists dashboard_feedback_created_at_idx
  on public.dashboard_feedback (created_at desc);
