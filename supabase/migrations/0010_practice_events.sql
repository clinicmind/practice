-- Measuring whether the growth features help (docs: 13-遊戲化規劃 section 5; owner approved 2026-12-18).
--
-- One small table of events. It records WHICH growth feature was used and HOW LONG an answer took,
-- never what anyone wrote: kinds are a fixed list, item and label are short lowercase codes, and the
-- only number is bounded. Goals, plans, check-ins and the private notes stay in the browser as the app
-- promises; they are not events.
--
-- Who sees what (row level security):
--   * a student inserts and reads only their own rows; the id, the owner and the time are set by the database;
--   * nobody updates or deletes from the browser; supervisors and anon see nothing.
--   * The owner reads the table with the service role for the evaluation, in aggregate.
-- Rows go with the account (on delete cascade).

create table practice_events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('answer_timed', 'growth_view', 'moment_shown', 'badge_earned', 'reminder_downloaded')),
  item_id    text check (item_id ~ '^[a-z0-9-]{1,80}$'),
  label      text check (label ~ '^[a-z0-9-]{1,40}$'),
  value      integer check (value between 0 and 3600),
  created_at timestamptz not null default now()
);
create index practice_events_user_time on practice_events (user_id, created_at);

alter table practice_events enable row level security;

create policy practice_events_select_own on practice_events for select to authenticated
  using (user_id = auth.uid());
create policy practice_events_insert_own on practice_events for insert to authenticated
  with check (user_id = auth.uid());

-- Column grants: the browser writes only the kind, the item, the label and the number.
revoke all on practice_events from anon, authenticated;
grant select on practice_events to authenticated;
grant insert (kind, item_id, label, value) on practice_events to authenticated;
