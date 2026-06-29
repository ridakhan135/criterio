-- Migration: cache structured CV parse (skills / years / seniority) per candidate
-- so the pipeline doesn't re-download and re-parse every PDF on each load.
-- Run once in the Supabase SQL editor.

alter table candidates add column if not exists parsed jsonb;
