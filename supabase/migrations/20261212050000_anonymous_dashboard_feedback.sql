create table if not exists public.dashboard_feedback (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('criticism', 'bug_report')),
  message text not null check (char_length(btrim(message)) between 5 and 3000),
  created_at timestamptz not null default now()
);

alter table public.dashboard_feedback enable row level security;

revoke all on public.dashboard_feedback from public, anon, authenticated;
grant insert on public.dashboard_feedback to anon, authenticated;

drop policy if exists "Anyone can submit anonymous dashboard feedback" on public.dashboard_feedback;
create policy "Anyone can submit anonymous dashboard feedback"
on public.dashboard_feedback
for insert
to anon, authenticated
with check (
  category in ('criticism', 'bug_report')
  and char_length(btrim(message)) between 5 and 3000
);

comment on table public.dashboard_feedback is 'Anonymous dashboard feedback. No account ID, email, IP address, or other submitter identifier is stored.';
