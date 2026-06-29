"""
Ghost-prevention alerts.
A candidate is "ghosted" if they've had no contact for >7 days and are still
active (not in offer or rejected). Computed live so it's always accurate.
"""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends

from services.auth_service import get_current_company
from services.supabase_client import get_client
from services.tenancy import verify_job

router = APIRouter()

GHOST_DAYS = 7
ACTIVE_EXCLUDE = ("offer", "rejected")


@router.get("/{job_id}", summary="List ghosted candidates for a job")
def ghosts_for_job(job_id: str, user=Depends(get_current_company)):
    verify_job(job_id, user)
    sb = get_client()
    rows = (
        sb.table("candidates")
        .select("id, name, email, stage, last_contact, created_at")
        .eq("job_id", job_id)
        .execute()
    ).data

    cutoff = datetime.now(timezone.utc) - timedelta(days=GHOST_DAYS)
    ghosts = []
    for c in rows:
        if c["stage"] in ACTIVE_EXCLUDE:
            continue
        # Use last_contact if present, else fall back to application date
        ref = c.get("last_contact") or c.get("created_at")
        if not ref:
            continue
        ref_dt = datetime.fromisoformat(ref.replace("Z", "+00:00"))
        if ref_dt < cutoff:
            days = (datetime.now(timezone.utc) - ref_dt).days
            ghosts.append({**c, "days_since_contact": days})

    return {"count": len(ghosts), "candidates": ghosts}
