"""
AI screening routes.
POST /api/screen/{job_id}  — score all unscreened candidates for a job.
"""

from fastapi import APIRouter, Depends, HTTPException

from services.ai_scorer import score_cv
from services.auth_service import get_current_company
from services.cv_extractor import extract_text_from_cv
from services.supabase_client import get_client

router = APIRouter()


@router.post("/{job_id}", summary="Batch-screen unscored candidates for a job")
def screen_job(job_id: str, rescore: bool = False, user=Depends(get_current_company)):
    sb = get_client()

    # Job description is the basis for scoring (.limit(1) → clean 404 on missing job)
    job = sb.table("jobs").select("description").eq("id", job_id).limit(1).execute()
    if not job.data:
        raise HTTPException(status_code=404, detail="Job not found")
    jd_text = job.data[0]["description"]

    # Candidates to score: unscored only, unless rescore=true
    q = sb.table("candidates").select("id, name, cv_url, ai_score").eq("job_id", job_id)
    candidates = q.execute().data

    results = []
    for c in candidates:
        if not rescore and c.get("ai_score") is not None:
            continue
        if not c.get("cv_url"):
            results.append({"id": c["id"], "name": c["name"], "status": "skipped — no CV"})
            continue

        try:
            cv_text = extract_text_from_cv(c["cv_url"])
            if not cv_text:
                results.append({"id": c["id"], "name": c["name"], "status": "skipped — empty CV"})
                continue

            scored = score_cv(jd_text, cv_text)

            # Update candidate score
            sb.table("candidates").update({"ai_score": scored["score"]}).eq("id", c["id"]).execute()

            # Append-only audit log
            sb.table("ai_audit_log").insert(
                {
                    "candidate_id": c["id"],
                    "score": scored["score"],
                    "reasoning": scored["reasoning"],
                    "jd_snapshot": jd_text,
                    "model_version": scored["model_version"],
                }
            ).execute()

            results.append(
                {
                    "id": c["id"],
                    "name": c["name"],
                    "status": "scored",
                    "score": scored["score"],
                }
            )
        except Exception as e:
            results.append({"id": c["id"], "name": c["name"], "status": f"error: {e}"})

    scored_count = sum(1 for r in results if r["status"] == "scored")
    return {"screened": scored_count, "results": results}


@router.get("/{candidate_id}/audit", summary="Get AI scoring history for a candidate")
def candidate_audit(candidate_id: str, user=Depends(get_current_company)):
    sb = get_client()
    rows = (
        sb.table("ai_audit_log")
        .select("score, reasoning, model_version, created_at")
        .eq("candidate_id", candidate_id)
        .order("created_at", desc=True)
        .execute()
    )
    return rows.data
