-- Biweekly submissions (reflection, case note, case report), built on reports (0005, 0006).
-- Approved plan: "Practice 去識別化提交區總體規劃" (2026-12-14).
--  - reports gain the kind of document, the two-week period it belongs to, a late flag, and where
--    the text is stored. The text itself is still never stored in this table.
--  - New text goes to a private Supabase Storage bucket with no client policies: only the `reports`
--    Edge Function (service role) reads or writes it, after row level security has said yes.
--  - A cohort's supervisor sets the start date; each period is 14 days, due on its 14th day, 23:59 Macau.

alter table cohorts add column submission_start date;

alter table reports
  add column kind         text    not null default 'case_report' check (kind in ('reflection', 'case_note', 'case_report')),
  add column period_start date,
  add column late         boolean not null default false,
  add column store        text    not null default 'drive' check (store in ('drive', 'supabase'));
create index reports_period_idx on reports (user_id, period_start);

-- Macau has no daylight saving time, so a fixed +8 hours is exact.
create function macau_date(at timestamptz) returns date
language sql immutable set search_path = public, pg_temp as $$
  select ((at at time zone 'UTC') + interval '8 hours')::date
$$;

-- The first day of the period that contains `day`. Before the start date, the first period.
create function submission_period(start date, day date) returns date
language sql immutable set search_path = public, pg_temp as $$
  select case
    when start is null or day is null then null
    when day < start then start
    else start + ((day - start) / 14) * 14
  end
$$;

-- A student's own schedule. Students cannot read cohorts, so this is a definer function
-- that returns only the caller's own cohort, and only these four values.
create function my_submission_schedule()
returns table (submission_start date, current_period date, term_end date, reports_enabled boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.submission_start, submission_period(c.submission_start, macau_date(now())), c.term_end, c.reports_enabled
  from profiles p join cohorts c on c.id = p.cohort_id
  where p.id = auth.uid()
$$;

-- Only the cohort's own supervisor sets the start date. Audited without any text.
create function set_submission_start(cohort uuid, start date) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not supervises_cohort(cohort) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update cohorts set submission_start = start where id = cohort;
  insert into audit_log (actor_id, action, target_table, target_id)
  values (auth.uid(), 'set_submission_start', 'cohorts', cohort);
end $$;

revoke all on function macau_date(timestamptz) from public;
revoke all on function submission_period(date, date) from public;
revoke all on function my_submission_schedule() from public;
revoke all on function set_submission_start(uuid, date) from public;
grant execute on function macau_date(timestamptz) to authenticated;
grant execute on function submission_period(date, date) to authenticated;
grant execute on function my_submission_schedule() to authenticated;
grant execute on function set_submission_start(uuid, date) to authenticated;

-- Private bucket for the text. Plain text only, at most 200 KB a file. No policy on storage.objects
-- is added for it, so a browser can never read or write it; the Edge Function uses the service role.
-- (Skipped where there is no storage schema, as in the test database.)
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('practice-submissions', 'practice-submissions', false, 204800, array['text/plain'])
    on conflict (id) do nothing;
  end if;
end $$;
