-- ============================================================
-- Criterio — semantic search (pgvector)
-- Run in the Supabase SQL editor. Idempotent.
-- Adds 384-dim embedding columns for CV<->JD similarity matching.
-- ============================================================

-- 1. Enable the vector extension
create extension if not exists vector;

-- 2. Embedding columns (BAAI/bge-small-en-v1.5 -> 384 dims)
alter table candidates add column if not exists embedding vector(384);
alter table jobs       add column if not exists embedding vector(384);

-- 3. Approximate-nearest-neighbour indexes (cosine distance).
--    Used by any `embedding <=> query` ordering (find-similar at scale).
create index if not exists idx_candidates_embedding
  on candidates using ivfflat (embedding vector_cosine_ops) with (lists = 100);
create index if not exists idx_jobs_embedding
  on jobs using ivfflat (embedding vector_cosine_ops) with (lists = 100);

-- 4. (Optional) RPC for scalable find-similar across candidates.
--    The app currently scopes + ranks in Python for tenant safety, but this is
--    here for when the candidate table grows large.
create or replace function match_candidates(
  query_embedding vector(384),
  exclude_id uuid,
  candidate_ids uuid[],
  match_count int default 5
)
returns table (id uuid, name text, email text, job_id uuid, similarity float)
language sql stable as $$
  select c.id, c.name, c.email, c.job_id,
         1 - (c.embedding <=> query_embedding) as similarity
  from candidates c
  where c.embedding is not null
    and c.id <> exclude_id
    and c.id = any(candidate_ids)
  order by c.embedding <=> query_embedding
  limit match_count;
$$;
