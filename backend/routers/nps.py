"""
NPS (Net Promoter Score) survey.

POST /api/nps              — candidate submits score (public, no auth)
GET  /api/nps/score        — NPS calculation: (promoters-detractors)/total × 100 (auth)
GET  /api/nps/responses    — recent responses with comments (auth)
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from services.auth_service import get_current_company
from services.supabase_client import get_client
from services.tenancy import company_job_ids

router = APIRouter()


def _company_candidate_ids(user) -> list:
    """All candidate ids across the caller's jobs — used to scope NPS aggregates."""
    sb = get_client()
    job_ids = company_job_ids(user)
    if not job_ids:
        return []
    return [
        c["id"] for c in sb.table("candidates").select("id").in_("job_id", job_ids).execute().data
    ]


class NpsIn(BaseModel):
    candidate_id: str  # survey is always opened via /nps/{candidate_id}
    score: int = Field(..., ge=1, le=10)
    comment: Optional[str] = ""


@router.post("", summary="Submit NPS score (public)")
def submit_nps(body: NpsIn):
    sb = get_client()

    # Derive exit_stage from the candidate's current stage (a valid candidate_stage
    # enum value) rather than trusting client input — empty strings break the enum.
    # .limit(1) instead of .single() so a missing candidate is a clean 404, not a 500.
    c = sb.table("candidates").select("stage").eq("id", body.candidate_id).limit(1).execute()
    if not c.data:
        raise HTTPException(status_code=404, detail="Candidate not found")

    sb.table("nps_responses").insert(
        {
            "candidate_id": body.candidate_id,
            "score": body.score,
            "comment": body.comment or None,
            "exit_stage": c.data[0]["stage"],
        }
    ).execute()
    return {"submitted": True}


@router.get("/score", summary="Get company NPS score")
def get_nps_score(user=Depends(get_current_company)):
    sb = get_client()
    cand_ids = _company_candidate_ids(user)
    rows = (
        sb.table("nps_responses").select("score").in_("candidate_id", cand_ids).execute().data
        if cand_ids
        else []
    )

    if not rows:
        return {"nps": None, "total": 0, "promoters": 0, "detractors": 0, "passives": 0}

    total = len(rows)
    promoters = sum(1 for r in rows if r["score"] >= 9)
    detractors = sum(1 for r in rows if r["score"] <= 6)
    passives = total - promoters - detractors
    nps = round((promoters - detractors) / total * 100)

    return {
        "nps": nps,
        "total": total,
        "promoters": promoters,
        "detractors": detractors,
        "passives": passives,
    }


@router.get("/responses", summary="Recent NPS responses with comments")
def get_responses(limit: int = 20, user=Depends(get_current_company)):
    sb = get_client()
    cand_ids = _company_candidate_ids(user)
    if not cand_ids:
        return []
    rows = (
        sb.table("nps_responses")
        .select("score, comment, exit_stage, created_at, candidate_id")
        .in_("candidate_id", cand_ids)
        .order("created_at", desc=True)
        .limit(limit)
        .execute()
    )
    return rows.data


@router.get("/trend", summary="Monthly NPS trend (last 6 months)")
def get_trend(user=Depends(get_current_company)):
    sb = get_client()
    cand_ids = _company_candidate_ids(user)
    rows = (
        sb.table("nps_responses")
        .select("score, created_at")
        .in_("candidate_id", cand_ids)
        .order("created_at")
        .execute()
        .data
        if cand_ids
        else []
    )

    # Group by month
    from collections import defaultdict
    from datetime import datetime

    monthly: dict[str, list[int]] = defaultdict(list)
    for r in rows:
        month = r["created_at"][:7]  # "2024-09"
        monthly[month].append(r["score"])

    trend = []
    for month in sorted(monthly.keys())[-6:]:
        scores = monthly[month]
        total = len(scores)
        promoters = sum(1 for s in scores if s >= 9)
        detractors = sum(1 for s in scores if s <= 6)
        nps = round((promoters - detractors) / total * 100) if total else None
        trend.append({"month": month, "nps": nps, "total": total})

    return trend
