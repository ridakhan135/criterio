"""
Server-generated reports.
GET /api/reports/{job_id}/fairness.pdf — quarterly fairness report PDF (auth required)
"""

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response

from services.auth_service import get_current_company
from services.pdf_report import build_fairness_pdf
from services.supabase_client import get_client
from services.tenancy import verify_job

router = APIRouter()


@router.get("/{job_id}/fairness.pdf", summary="Download the quarterly fairness report (PDF)")
def fairness_report(job_id: str, user=Depends(get_current_company)):
    verify_job(job_id, user)
    sb = get_client()

    job = sb.table("jobs").select("title").eq("id", job_id).limit(1).execute()
    if not job.data:
        raise HTTPException(status_code=404, detail="Job not found")
    job_title = job.data[0]["title"]

    candidates = sb.table("candidates").select("stage").eq("job_id", job_id).execute().data

    cand_ids = [
        c["id"] for c in sb.table("candidates").select("id").eq("job_id", job_id).execute().data
    ]
    audit_logs = []
    if cand_ids:
        audit_logs = (
            sb.table("ai_audit_log").select("score").in_("candidate_id", cand_ids).execute().data
        )

    pdf_bytes = build_fairness_pdf(job_title, candidates, audit_logs)
    filename = f"fairness-report-{job_id[:8]}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
