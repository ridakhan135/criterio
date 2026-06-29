"""
Supervised ML routes — hire-likelihood model.
  POST /api/ml/train               — (re)train the model, return metrics
  GET  /api/ml/status              — model metadata + metrics
  GET  /api/ml/predict/{cand_id}   — P(offer) for one candidate
"""

import json
import os

from fastapi import APIRouter, Depends, HTTPException

from ml import predictor
from ml import train as trainer
from routers.jobs import _company_id_for_user
from services.auth_service import get_current_company
from services.supabase_client import get_client

router = APIRouter()

ADVANCED_STAGES = {"interview", "final", "offer"}


def _band(score):
    if score is None:
        return None
    return "high" if score >= 70 else "medium" if score >= 40 else "low"


@router.post("/train", summary="(Re)train the hire-likelihood model")
def train_model(user=Depends(get_current_company)):
    try:
        meta = trainer.main()
        predictor.reload_model()
        return meta
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Training failed: {e}")


@router.get("/status", summary="Model status + metrics")
def status(user=Depends(get_current_company)):
    if not predictor.is_trained() or not os.path.exists(trainer.METRICS_PATH):
        return {"trained": False}
    with open(trainer.METRICS_PATH) as f:
        return {"trained": True, **json.load(f)}


@router.get("/fairness", summary="AI scoring fairness / audit dashboard (company-wide)")
def fairness(user=Depends(get_current_company)):
    sb = get_client()
    company_id = _company_id_for_user(user["user_id"])
    job_ids = [
        j["id"] for j in sb.table("jobs").select("id").eq("company_id", company_id).execute().data
    ]
    if not job_ids:
        return {"total": 0, "scored": 0, "bands": [], "four_fifths": None, "recent_audit": []}

    cands = (
        sb.table("candidates")
        .select("id, ai_score, stage, job_id")
        .in_("job_id", job_ids)
        .execute()
        .data
    )
    total = len(cands)
    scored = [c for c in cands if c.get("ai_score") is not None]
    overall_avg = round(sum(c["ai_score"] for c in scored) / len(scored), 1) if scored else None

    bands = {"high": [], "medium": [], "low": []}
    for c in scored:
        bands[_band(c["ai_score"])].append(c)

    band_rows = []
    rates = {}
    for name in ["high", "medium", "low"]:
        members = bands[name]
        advanced = sum(1 for c in members if c["stage"] in ADVANCED_STAGES)
        rejected = sum(1 for c in members if c["stage"] == "rejected")
        decided = advanced + rejected
        rate = round(advanced / decided, 3) if decided else None
        if rate is not None:
            rates[name] = rate
        band_rows.append(
            {
                "band": name,
                "count": len(members),
                "advanced": advanced,
                "rejected": rejected,
                "advance_rate": rate,
            }
        )

    # Four-fifths (80%) rule across score bands: lowest selection rate / highest.
    four_fifths = (
        round(min(rates.values()) / max(rates.values()), 3)
        if len(rates) >= 2 and max(rates.values()) > 0
        else None
    )

    cand_ids = [c["id"] for c in cands]
    recent = []
    if cand_ids:
        rows = (
            sb.table("ai_audit_log")
            .select("score, reasoning, model_version, created_at, candidates(name)")
            .in_("candidate_id", cand_ids)
            .order("created_at", desc=True)
            .limit(8)
            .execute()
            .data
        )
        recent = [
            {
                "name": (r.get("candidates") or {}).get("name"),
                "score": r.get("score"),
                "reasoning": r.get("reasoning"),
                "model_version": r.get("model_version"),
                "created_at": r.get("created_at"),
            }
            for r in rows
        ]

    # Bias alert: flag any cohort (here: a job) whose average AI score sits
    # 15+ points below the company-wide average. (Demographic cohorts would
    # require protected attributes, which we intentionally don't collect.)
    alerts = []
    if overall_avg is not None:
        titles = {
            j["id"]: j["title"]
            for j in sb.table("jobs").select("id, title").in_("id", job_ids).execute().data
        }
        by_job = {}
        for c in scored:
            by_job.setdefault(c["job_id"], []).append(c["ai_score"])
        for jid, vals in by_job.items():
            if len(vals) >= 3:
                avg = round(sum(vals) / len(vals), 1)
                if overall_avg - avg >= 15:
                    alerts.append(
                        {
                            "cohort": titles.get(jid, "Job"),
                            "avg": avg,
                            "delta": round(overall_avg - avg, 1),
                            "n": len(vals),
                        }
                    )
    alerts.sort(key=lambda a: -a["delta"])

    return {
        "total": total,
        "scored": len(scored),
        "scored_pct": round(100 * len(scored) / total) if total else 0,
        "overall_avg": overall_avg,
        "bands": band_rows,
        "four_fifths": four_fifths,
        "four_fifths_pass": (four_fifths is None) or (four_fifths >= 0.8),
        "alerts": alerts,
        "recent_audit": recent,
    }


@router.get("/predict/{candidate_id}", summary="Hire-likelihood for a candidate")
def predict_candidate(candidate_id: str, user=Depends(get_current_company)):
    sb = get_client()
    row = (
        sb.table("candidates")
        .select("id, job_id, ai_score, cv_url, cover_note, stage, embedding")
        .eq("id", candidate_id)
        .limit(1)
        .execute()
        .data
    )
    if not row:
        raise HTTPException(status_code=404, detail="Candidate not found")
    c = row[0]
    job = sb.table("jobs").select("embedding").eq("id", c["job_id"]).limit(1).execute().data
    job_emb = job[0]["embedding"] if job else None
    try:
        return predictor.predict(c, job_emb)
    except predictor.ModelNotTrained as e:
        raise HTTPException(status_code=409, detail=str(e))
