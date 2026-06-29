-- Migration: split candidate notes into recruiter-only notes vs. AI feedback.
-- `is_feedback = true`  → used by the AI when drafting candidate emails.
-- `is_feedback = false` → recruiter-only (the default); never used for emails.
-- Run this once in the Supabase SQL editor on an existing project.

alter table notes
  add column if not exists is_feedback boolean not null default false;

-- Drop the earlier `hidden` column if a previous migration added it (unused now).
alter table notes
  drop column if exists hidden;
