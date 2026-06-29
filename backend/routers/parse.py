"""
Structured CV parsing routes.
  GET /api/parse/job/{job_id}        — parsed skills/years/seniority for all candidates
  GET /api/parse/gap/{job_id}        — JD-required skills vs each candidate's skills
  GET /api/parse/candidate/{cand_id} — parsed data for one candidate

Parsed data is cached in candidates.parsed (jsonb) — computed once at apply time
and lazily backfilled here, so we don't re-download/re-parse PDFs on every load.
"""

from fastapi import APIRouter, Depends, HTTPException

from routers.jobs import _company_id_for_user
from services.auth_service import get_current_company
from services.cv_parser import parse_cv, parse_text
from services.supabase_client import get_client

router = APIRouter()

EMPTY = {"skills": [], "years_experience": None, "seniority": None}


def _assert_owns_job(sb, user, job_id):
    company_id = _company_id_for_user(user["user_id"])
    job = (
        sb.table("jobs")
        .select("id")
        .eq("id", job_id)
        .eq("company_id", company_id)
        .limit(1)
        .execute()
    )
    if not job.data:
        raise HTTPException(status_code=404, detail="Job not found")


def _fetch_candidates(sb, job_id):
    """Fetch candidates including the cached `parsed` column if it exists."""
    try:
        return (
            sb.table("candidates").select("id, cv_url, parsed").eq("job_id", job_id).execute().data,
            True,
        )
    except Exception:
        return (
            sb.table("candidates").select("id, cv_url").eq("job_id", job_id).execute().data,
            False,
        )


def _parsed_for(sb, c, has_col):
    """Use the cached parse if present; otherwise compute and lazily persist."""
    if c.get("parsed"):
        return c["parsed"]
    if not c.get("cv_url"):
        return dict(EMPTY)
    try:
        p = parse_cv(c["cv_url"])
    except Exception:
        return dict(EMPTY)
    if has_col:
        try:
            sb.table("candidates").update({"parsed": p}).eq("id", c["id"]).execute()
        except Exception:
            pass
    return p


@router.get("/job/{job_id}", summary="Parsed CV data for every candidate in a job")
def parse_job(job_id: str, user=Depends(get_current_company)):
    sb = get_client()
    _assert_owns_job(sb, user, job_id)
    rows, has_col = _fetch_candidates(sb, job_id)
    return {c["id"]: _parsed_for(sb, c, has_col) for c in rows}


@router.get("/gap/{job_id}", summary="Skills gap: JD-required skills vs each candidate's skills")
def skills_gap(job_id: str, user=Depends(get_current_company)):
    sb = get_client()
    _assert_owns_job(sb, user, job_id)
    job = sb.table("jobs").select("title, description").eq("id", job_id).limit(1).execute().data
    jd_text = f"{job[0].get('title','')}\n{job[0].get('description','')}" if job else ""
    job_skills = parse_text(jd_text)["skills"]

    rows, has_col = _fetch_candidates(sb, job_id)
    candidates = {}
    for c in rows:
        cset = set((_parsed_for(sb, c, has_col).get("skills")) or [])
        matched = [s for s in job_skills if s in cset]
        missing = [s for s in job_skills if s not in cset]
        overlap = round(100 * len(matched) / len(job_skills)) if job_skills else None
        candidates[c["id"]] = {"matched": matched, "missing": missing, "overlap_pct": overlap}
    return {"job_skills": job_skills, "candidates": candidates}


@router.get("/candidate/{candidate_id}", summary="Parsed CV data for one candidate")
def parse_candidate(candidate_id: str, user=Depends(get_current_company)):
    sb = get_client()
    try:
        row = (
            sb.table("candidates")
            .select("id, cv_url, parsed")
            .eq("id", candidate_id)
            .limit(1)
            .execute()
            .data
        )
        has_col = True
    except Exception:
        row = (
            sb.table("candidates")
            .select("id, cv_url")
            .eq("id", candidate_id)
            .limit(1)
            .execute()
            .data
        )
        has_col = False
    if not row:
        raise HTTPException(status_code=404, detail="Candidate not found")
    return _parsed_for(sb, row[0], has_col)
