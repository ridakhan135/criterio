"""
AI insight routes (LLM-powered, no training required).
  GET  /api/ai/summary/{candidate_id}  — summarise a CV vs the job description
  POST /api/ai/compare                 — side-by-side compare of 2-3 candidates
"""

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from services.ai_scorer import compare_candidates, summarize_cv
from services.auth_service import get_current_company
from services.cv_extractor import extract_text_from_cv
from services.supabase_client import get_client

router = APIRouter()


def _candidate_with_jd(sb, candidate_id: str):
    row = (
        sb.table("candidates")
        .select("id, name, cv_url, ai_score, jobs(title, description)")
        .eq("id", candidate_id)
        .limit(1)
        .execute()
    )
    if not row.data:
        raise HTTPException(status_code=404, detail="Candidate not found")
    return row.data[0]


@router.get("/summary/{candidate_id}", summary="AI summary of a CV vs the job")
def cv_summary(candidate_id: str, user=Depends(get_current_company)):
    sb = get_client()
    c = _candidate_with_jd(sb, candidate_id)
    if not c.get("cv_url"):
        raise HTTPException(status_code=400, detail="No CV on file for this candidate")
    jd = (c.get("jobs") or {}).get("description", "")
    try:
        cv_text = extract_text_from_cv(c["cv_url"])
        if not cv_text:
            raise HTTPException(status_code=422, detail="Could not read text from this CV")
        return summarize_cv(jd, cv_text)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Summary failed: {e}")


class CompareRequest(BaseModel):
    candidate_ids: List[str]


@router.post("/compare", summary="AI side-by-side compare of 2-3 candidates")
def compare(body: CompareRequest, user=Depends(get_current_company)):
    if not (2 <= len(body.candidate_ids) <= 3):
        raise HTTPException(status_code=422, detail="Select 2 or 3 candidates to compare")
    sb = get_client()
    jd = ""
    cands = []
    for cid in body.candidate_ids:
        c = _candidate_with_jd(sb, cid)
        if not jd:
            jd = (c.get("jobs") or {}).get("description", "")
        cv_text = ""
        if c.get("cv_url"):
            try:
                cv_text = extract_text_from_cv(c["cv_url"])
            except Exception:
                cv_text = ""
        cands.append({"name": c["name"], "cv_text": cv_text, "score": c.get("ai_score")})
    try:
        return compare_candidates(jd, cands)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Compare failed: {e}")
