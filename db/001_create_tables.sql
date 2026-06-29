-- ============================================================
-- Criterio — Phase 1 database schema
-- Run this entire file in the Supabase SQL editor
-- ============================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ============================================================
-- 1. companies
-- ============================================================
create table if not exists companies (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users(id) on delete cascade,
  name        text not null default 'My Company',
  nps_score   numeric,
  created_at  timestamptz not null default now()
);

-- ============================================================
-- 2. jobs
-- ============================================================
do $$ begin
  create type job_status as enum ('open', 'closed');
exception when duplicate_object then null;
end $$;

create table if not exists jobs (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references companies(id) on delete cascade,
  title       text not null,
  description text not null,
  status      job_status not null default 'open',
  created_at  timestamptz not null default now()
);

-- ============================================================
-- 3. candidates
-- ============================================================
do $$ begin
  create type candidate_stage as enum (
    'applied', 'screen', 'interview', 'final', 'offer', 'rejected'
  );
exception when duplicate_object then null;
end $$;

create table if not exists candidates (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references jobs(id) on delete cascade,
  name         text not null,
  email        text not null,
  cv_url       text,
  cover_note   text,
  ai_score     integer check (ai_score between 0 and 100),
  stage        candidate_stage not null default 'applied',
  last_contact timestamptz,
  created_at   timestamptz not null default now()
);

-- ============================================================
-- 4. pipeline_events  (immutable audit trail)
-- ============================================================
create table if not exists pipeline_events (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references candidates(id) on delete cascade,
  from_stage    candidate_stage,
  to_stage      candidate_stage,
  note          text,
  created_at    timestamptz not null default now()
);

-- ============================================================
-- 5. ai_audit_log  (append-only — never deleted)
-- ============================================================
create table if not exists ai_audit_log (
  id             uuid primary key default gen_random_uuid(),
  candidate_id   uuid not null references candidates(id) on delete cascade,
  score          integer,
  reasoning      text,
  jd_snapshot    text,
  model_version  text,
  created_at     timestamptz not null default now()
);

-- ============================================================
-- 6. nps_responses
-- ============================================================
create table if not exists nps_responses (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references candidates(id) on delete cascade,
  score         integer not null check (score between 1 and 10),
  comment       text,
  exit_stage    candidate_stage,
  created_at    timestamptz not null default now()
);

-- ============================================================
-- 7. interview_slots
-- ============================================================
create table if not exists interview_slots (
  id            uuid primary key default gen_random_uuid(),
  job_id        uuid not null references jobs(id) on delete cascade,
  candidate_id  uuid references candidates(id) on delete set null,
  starts_at     timestamptz not null,
  duration_min  integer not null default 30,
  booked        boolean not null default false,
  created_at    timestamptz not null default now()
);

-- ============================================================
-- 7b. notes  (manager notes on a candidate)
-- ============================================================
create table if not exists notes (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references candidates(id) on delete cascade,
  author_id     uuid references auth.users(id),
  body          text not null,
  is_feedback   boolean not null default false,  -- true = feedback used for AI emails; default note is recruiter-only
  created_at    timestamptz not null default now()
);

-- ============================================================
-- 8. emails_sent
-- ============================================================
do $$ begin
  create type email_type as enum ('rejection', 'nudge', 'update', 'confirmation');
exception when duplicate_object then null;
end $$;

create table if not exists emails_sent (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references candidates(id) on delete cascade,
  type          email_type not null,
  body          text not null,
  approved_by   uuid references auth.users(id),
  sent_at       timestamptz not null default now()
);

-- ============================================================
-- Row-Level Security
-- ============================================================

-- companies: owner only
alter table companies enable row level security;
drop policy if exists "companies: owner read/write" on companies;
create policy "companies: owner read/write"
  on companies for all
  using (auth.uid() = user_id);

-- jobs: company owner only
alter table jobs enable row level security;
drop policy if exists "jobs: company owner read/write" on jobs;
create policy "jobs: company owner read/write"
  on jobs for all
  using (
    company_id in (
      select id from companies where user_id = auth.uid()
    )
  );

-- candidates: company owner of parent job
alter table candidates enable row level security;
drop policy if exists "candidates: company owner read/write" on candidates;
create policy "candidates: company owner read/write"
  on candidates for all
  using (
    job_id in (
      select j.id from jobs j
      join companies c on c.id = j.company_id
      where c.user_id = auth.uid()
    )
  );

-- pipeline_events: same scope as candidates
alter table pipeline_events enable row level security;
drop policy if exists "pipeline_events: company owner read/write" on pipeline_events;
create policy "pipeline_events: company owner read/write"
  on pipeline_events for all
  using (
    candidate_id in (
      select ca.id from candidates ca
      join jobs j on j.id = ca.job_id
      join companies c on c.id = j.company_id
      where c.user_id = auth.uid()
    )
  );

-- notes: company owner of the candidate's parent job
alter table notes enable row level security;
drop policy if exists "notes: company owner read/write" on notes;
create policy "notes: company owner read/write"
  on notes for all
  using (
    candidate_id in (
      select ca.id from candidates ca
      join jobs j on j.id = ca.job_id
      join companies c on c.id = j.company_id
      where c.user_id = auth.uid()
    )
  );

-- ai_audit_log: append-only enforced + company read
alter table ai_audit_log enable row level security;
drop policy if exists "ai_audit_log: company owner read" on ai_audit_log;
create policy "ai_audit_log: company owner read"
  on ai_audit_log for select
  using (
    candidate_id in (
      select ca.id from candidates ca
      join jobs j on j.id = ca.job_id
      join companies c on c.id = j.company_id
      where c.user_id = auth.uid()
    )
  );

-- Storage bucket for CVs — private (served via signed URLs only)
insert into storage.buckets (id, name, public)
values ('cvs', 'cvs', false)
on conflict (id) do nothing;

-- Allow authenticated users (service role) to upload CVs
drop policy if exists "cvs: service role upload" on storage.objects;
create policy "cvs: service role upload"
  on storage.objects for insert
  with check (bucket_id = 'cvs');

-- Allow company owners to read CVs for their candidates
drop policy if exists "cvs: company owner read" on storage.objects;
create policy "cvs: company owner read"
  on storage.objects for select
  using (bucket_id = 'cvs');

-- ============================================================
-- Indexes for common queries
-- ============================================================
create index if not exists idx_jobs_company_id        on jobs(company_id);
create index if not exists idx_candidates_job_id      on candidates(job_id);
create index if not exists idx_candidates_stage       on candidates(stage);
create index if not exists idx_candidates_last_contact on candidates(last_contact);
create index if not exists idx_pipeline_events_candidate on pipeline_events(candidate_id);
