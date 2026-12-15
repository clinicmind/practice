-- Supervisor scores and comments on practice responses (and walkthrough decision points).
--
-- Two tables, not one table with a `target_kind` column: each row can then point at its target with a real
-- foreign key (cascade on delete) and each policy is one plain join. A generic table would need triggers
-- to check that the target exists, and it would never cascade. The two tables are the same shape.
--
-- Who sees what (decided here, by row level security; the front end decides nothing):
--   * the supervisor of the student's cohort reads, writes and releases drafts and released rows;
--   * a student reads only RELEASED feedback on their OWN responses; never a draft; never writes;
--   * everyone else (other cohort's supervisor, other students, anon) sees nothing.
-- Releasing is audited by who, when and which row; the score and the comment are never written to audit_log.

-- ---------------------------------------------------------------- helpers

create function supervises_attempt(attempt uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from attempts a where a.id = attempt and is_supervisor_of(a.user_id))
$$;
create function owns_attempt(attempt uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from attempts a where a.id = attempt and a.user_id = auth.uid())
$$;
create function supervises_decision(decision uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from decisions d where d.id = decision and is_supervisor_of(d.user_id))
$$;
create function owns_decision(decision uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from decisions d where d.id = decision and d.user_id = auth.uid())
$$;
revoke all on function supervises_attempt(uuid), owns_attempt(uuid), supervises_decision(uuid), owns_decision(uuid) from public;
grant execute on function supervises_attempt(uuid), owns_attempt(uuid), supervises_decision(uuid), owns_decision(uuid) to authenticated;

-- ---------------------------------------------------------------- tables

create table attempt_feedback (
  id          uuid primary key default gen_random_uuid(),
  attempt_id  uuid not null unique references attempts (id) on delete cascade,
  author_id   uuid references auth.users (id) on delete set null,
  score       smallint check (score between 1 and 4),
  comment     text not null default '' check (char_length(comment) <= 2000),
  status      text not null default 'draft' check (status in ('draft', 'released')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  released_at timestamptz,
  -- A release says something: a score, a comment, or both.
  constraint attempt_feedback_release_has_content check (status = 'draft' or score is not null or btrim(comment) <> '')
);

create table decision_feedback (
  id          uuid primary key default gen_random_uuid(),
  decision_id uuid not null unique references decisions (id) on delete cascade,
  author_id   uuid references auth.users (id) on delete set null,
  score       smallint check (score between 1 and 4),
  comment     text not null default '' check (char_length(comment) <= 2000),
  status      text not null default 'draft' check (status in ('draft', 'released')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  released_at timestamptz,
  constraint decision_feedback_release_has_content check (status = 'draft' or score is not null or btrim(comment) <> '')
);

alter table attempt_feedback  enable row level security;
alter table decision_feedback enable row level security;

-- ---------------------------------------------------------------- triggers

-- Timestamps are the database's, never the browser's. Releasing is one way: a student may already have read it.
-- The target cannot be moved to another response once a row exists.
create function feedback_stamp() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  target_changed boolean;
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.released_at := case when new.status = 'released' then now() else null end;
  else
    if tg_table_name = 'attempt_feedback' then
      target_changed := new.attempt_id is distinct from old.attempt_id;
    else
      target_changed := to_jsonb(new) ->> 'decision_id' is distinct from to_jsonb(old) ->> 'decision_id';
    end if;
    if target_changed then
      raise exception 'feedback cannot be moved to another response' using errcode = '42501';
    end if;
    if old.status = 'released' and new.status <> 'released' then
      raise exception 'released feedback cannot go back to draft' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
    new.updated_at := now();
    new.released_at := case
      when old.status = 'released' then old.released_at
      when new.status = 'released' then now()
      else null end;
  end if;
  return new;
end $$;

-- Who, when, which row. No score, no comment. Security definer: nobody can insert into audit_log directly.
create function audit_feedback_release() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'released' and (tg_op = 'INSERT' or old.status is distinct from 'released') then
    insert into audit_log (actor_id, action, target_table, target_id)
    values (coalesce(new.author_id, auth.uid()), 'release_feedback', tg_table_name, new.id);
  end if;
  return new;
end $$;
revoke all on function feedback_stamp() from public;
revoke all on function audit_feedback_release() from public;

create trigger attempt_feedback_stamp before insert or update on attempt_feedback
  for each row execute function feedback_stamp();
create trigger decision_feedback_stamp before insert or update on decision_feedback
  for each row execute function feedback_stamp();
create trigger attempt_feedback_audit after insert or update on attempt_feedback
  for each row execute function audit_feedback_release();
create trigger decision_feedback_audit after insert or update on decision_feedback
  for each row execute function audit_feedback_release();

-- ---------------------------------------------------------------- policies

create policy attempt_feedback_select on attempt_feedback for select to authenticated
  using (supervises_attempt(attempt_id) or (status = 'released' and owns_attempt(attempt_id)));
create policy attempt_feedback_insert on attempt_feedback for insert to authenticated
  with check (supervises_attempt(attempt_id) and author_id = auth.uid());
create policy attempt_feedback_update on attempt_feedback for update to authenticated
  using (supervises_attempt(attempt_id))
  with check (supervises_attempt(attempt_id) and author_id = auth.uid());

create policy decision_feedback_select on decision_feedback for select to authenticated
  using (supervises_decision(decision_id) or (status = 'released' and owns_decision(decision_id)));
create policy decision_feedback_insert on decision_feedback for insert to authenticated
  with check (supervises_decision(decision_id) and author_id = auth.uid());
create policy decision_feedback_update on decision_feedback for update to authenticated
  using (supervises_decision(decision_id))
  with check (supervises_decision(decision_id) and author_id = auth.uid());

-- ---------------------------------------------------------------- privileges

-- No delete. Column grants: the target, the author and the timestamps cannot be written by the browser.
revoke all on attempt_feedback, decision_feedback from anon;
grant select on attempt_feedback, decision_feedback to authenticated;
grant insert (attempt_id, author_id, score, comment, status) on attempt_feedback to authenticated;
grant update (score, comment, status) on attempt_feedback to authenticated;
grant insert (decision_id, author_id, score, comment, status) on decision_feedback to authenticated;
grant update (score, comment, status) on decision_feedback to authenticated;
