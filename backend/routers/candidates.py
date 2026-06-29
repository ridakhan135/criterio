import logging
import os
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException

from models.schemas import NoteIn, ScoreOverride, StageUpdate
from routers.jobs import _company_id_for_user
from services import retention
from services.auth_service import get_current_company
from services.supabase_client import get_client
from services.tenancy import verify_candidate, verify_job

logger = logging.getLogger(__name__)

router = APIRouter()

NPS_TRIGGER_STAGES = {"offer", "rejected"}


def _schedule_nps_email(candidate_id: str, stage: str):
    """Queue a 24h-delayed NPS survey email via the running APScheduler."""
    try:
        from scheduler import scheduler

        run_at = datetime.now(timezone.utc) + timedelta(hours=24)

        def send_nps():
            sb = get_client()
            rows = (
                sb.table("candidates")
                .select("name, email, jobs(title)")
                .eq("id", candidate_id)
                .limit(1)
                .execute()
                .data
            )
            if not rows:
                return
            c = rows[0]
            name = c["name"]
            job_title = (c.get("jobs") or {}).get("title", "the role")
            survey_url = f"{os.getenv('FRONTEND_URL', 'http://localhost:5173')}/nps/{candidate_id}"
            body = (
                f"Hi {name},\n\n"
                f"Thank you for going through the interview process for {job_title}. "
                f"We'd love to hear about your experience.\n\n"
                f"It takes 30 seconds: {survey_url}\n\n"
                f"Thanks,\nThe Hiring Team"
            )
            from services.mailer import send_email

            send_email(to=c["email"], subject="Quick question about your experience", text=body)
            sb.table("emails_sent").insert(
                {
                    "candidate_id": candidate_id,
                    "type": "update",
                    "body": body,
                    "approved_by": None,
                }
            ).execute()

        scheduler.add_job(
            send_nps, "date", run_date=run_at, id=f"nps_{candidate_id}", replace_existing=True
        )
    except Exception as exc:
        # Never block a stage move because of NPS scheduling, but don't swallow silently.
        logger.warning("Failed to schedule NPS email for candidate %s: %s", candidate_id, exc)


@router.get("/candidates/{job_id}", summary="List candidates for a job")
def list_candidates(job_id: str, user=Depends(get_current_company)):
    verify_job(job_id, user)
    sb = get_client()
    rows = (
        sb.table("candidates")
        .select(
            "id, job_id, name, email, cv_url, cover_note, ai_score, stage, last_contact, created_at"
        )
        .eq("job_id", job_id)
        .order("created_at")
        .execute()
    )
    return rows.data


@router.get("/candidate/{candidate_id}/cv", summary="Get a signed URL for a candidate's CV")
def get_cv_url(candidate_id: str, user=Depends(get_current_company)):
    verify_candidate(candidate_id, user)
    sb = get_client()
    row = sb.table("candidates").select("cv_url").eq("id", candidate_id).limit(1).execute()
    if not row.data or not row.data[0].get("cv_url"):
        raise HTTPException(status_code=404, detail="No CV on file for this candidate")

    # Stored cv_url looks like .../storage/v1/object/public/cvs/<path>
    cv_url = row.data[0]["cv_url"]
    marker = "/cvs/"
    if marker not in cv_url:
        raise HTTPException(status_code=400, detail="Unrecognised CV path")
    path = cv_url.split(marker, 1)[1].split("?", 1)[0]

    signed = sb.storage.from_("cvs").create_signed_url(path, 3600)  # 1-hour link
    return {"url": signed.get("signedURL") or signed.get("signedUrl")}


@router.patch("/candidates/{candidate_id}/stage", summary="Move candidate to new stage")
def update_stage(candidate_id: str, body: StageUpdate, user=Depends(get_current_company)):
    verify_candidate(candidate_id, user)
    sb = get_client()

    # Fetch current stage for audit log
    current = (
        sb.table("candidates").select("stage, job_id").eq("id", candidate_id).limit(1).execute()
    )
    if not current.data:
        raise HTTPException(status_code=404, detail="Candidate not found")

    from_stage = current.data[0]["stage"]

    # Record the move first so the audit trail can't be lost if the update fails.
    sb.table("pipeline_events").insert(
        {
            "candidate_id": candidate_id,
            "from_stage": from_stage,
            "to_stage": body.stage,
        }
    ).execute()

    # Moving a candidate counts as activity — reset the ghost timer so they
    # drop off the "needs attention" list. (Also updated on emails/snooze.)
    now = datetime.now(timezone.utc).isoformat()
    sb.table("candidates").update({"stage": body.stage, "last_contact": now}).eq(
        "id", candidate_id
    ).execute()

    # Queue NPS survey email 24h after final decision
    if body.stage in NPS_TRIGGER_STAGES and from_stage not in NPS_TRIGGER_STAGES:
        _schedule_nps_email(candidate_id, body.stage)

    return {"candidate_id": candidate_id, "stage": body.stage}


@router.get("/audit/{job_id}", summary="AI audit log for all candidates in a job")
def job_audit_log(job_id: str, user=Depends(get_current_company)):
    verify_job(job_id, user)
    sb = get_client()
    # Scope to this job's candidates IN THE QUERY rather than scanning the whole
    # global audit table and filtering in Python.
    job_candidate_ids = [
        c["id"] for c in sb.table("candidates").select("id").eq("job_id", job_id).execute().data
    ]
    if not job_candidate_ids:
        return []
    rows = (
        sb.table("ai_audit_log")
        .select(
            "score, reasoning, jd_snapshot, model_version, created_at, candidate_id, candidates(name, stage)"
        )
        .in_("candidate_id", job_candidate_ids)
        .order("created_at", desc=True)
        .execute()
    )
    return rows.data


@router.post("/candidates/{candidate_id}/notes", summary="Add a note to a candidate")
def add_note(candidate_id: str, body: NoteIn, user=Depends(get_current_company)):
    verify_candidate(candidate_id, user)
    sb = get_client()
    payload = {
        "candidate_id": candidate_id,
        "author_id": user["user_id"],
        "body": body.body,
        "is_feedback": body.is_feedback,
    }
    try:
        row = sb.table("notes").insert(payload).execute()
    except Exception:
        # `is_feedback` column not migrated yet — fall back so notes still save
        payload.pop("is_feedback", None)
        row = sb.table("notes").insert(payload).execute()
    return row.data[0]


@router.get("/candidates/{candidate_id}/notes", summary="Get candidate notes")
def get_notes(candidate_id: str, user=Depends(get_current_company)):
    verify_candidate(candidate_id, user)
    sb = get_client()
    rows = (
        sb.table("notes").select("*").eq("candidate_id", candidate_id).order("created_at").execute()
    )
    return rows.data


@router.patch(
    "/candidates/{candidate_id}/score",
    summary="Manually override the AI score (human-in-the-loop, logged)",
)
def override_score(candidate_id: str, body: ScoreOverride, user=Depends(get_current_company)):
    if not (0 <= body.score <= 100):
        raise HTTPException(status_code=422, detail="Score must be between 0 and 100")
    if not body.note.strip():
        raise HTTPException(status_code=422, detail="A reason is required for an override")
    verify_candidate(candidate_id, user)
    sb = get_client()
    cur = sb.table("candidates").select("id, ai_score").eq("id", candidate_id).limit(1).execute()
    if not cur.data:
        raise HTTPException(status_code=404, detail="Candidate not found")
    prev = cur.data[0].get("ai_score")

    sb.table("candidates").update({"ai_score": body.score}).eq("id", candidate_id).execute()
    # Append-only audit entry so the override is fully traceable.
    sb.table("ai_audit_log").insert(
        {
            "candidate_id": candidate_id,
            "score": body.score,
            "reasoning": f"Manual override by hiring manager (was {prev if prev is not None else 'unscored'}). Reason: {body.note.strip()}",
            "model_version": "manual-override",
        }
    ).execute()
    return {"candidate_id": candidate_id, "ai_score": body.score, "previous": prev}


@router.get("/gdpr/eligible", summary="Candidates past the data-retention window (dry run)")
def gdpr_eligible(older_than_days: int = None, user=Depends(get_current_company)):
    sb = get_client()
    company_id = _company_id_for_user(user["user_id"])
    rows = retention.eligible(sb, older_than_days=older_than_days, company_id=company_id)
    return {
        "count": len(rows),
        "candidates": [
            {
                "id": r["id"],
                "name": r["name"],
                "stage": r["stage"],
                "last_activity": r.get("last_contact") or r.get("created_at"),
            }
            for r in rows
        ],
    }


@router.post("/gdpr/purge", summary="Delete candidates past the retention window (CV + cascade)")
def gdpr_purge(
    older_than_days: int = None, dry_run: bool = True, user=Depends(get_current_company)
):
    sb = get_client()
    company_id = _company_id_for_user(user["user_id"])
    rows = retention.eligible(sb, older_than_days=older_than_days, company_id=company_id)
    if dry_run:
        return {
            "dry_run": True,
            "eligible": len(rows),
            "candidates": [{"id": r["id"], "name": r["name"]} for r in rows],
        }
    deleted = retention.purge(sb, rows)
    return {"dry_run": False, "deleted": deleted}


@router.post(
    "/candidates/{candidate_id}/snooze", summary="Snooze ghost alert by touching last_contact"
)
def snooze_candidate(candidate_id: str, user=Depends(get_current_company)):
    sb = get_client()
    now = datetime.now(timezone.utc).isoformat()
    sb.table("candidates").update({"last_contact": now}).eq("id", candidate_id).execute()
    return {"snoozed": True}


@router.get("/candidate/status", summary="Candidate checks their own status (magic link auth)")
def candidate_status(user=Depends(get_current_company)):
    """
    After a candidate clicks their magic link they land here.
    Returns their latest application stage and last_contact date.
    """
    sb = get_client()
    rows = (
        sb.table("candidates")
        .select("id, stage, last_contact, job_id, jobs(title)")
        .eq("email", user["payload"].get("email", ""))
        .order("created_at", desc=True)
        .execute()
    )
    return rows.data
