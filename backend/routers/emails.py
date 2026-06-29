"""
Email drafting + sending.
POST /api/emails/draft  — generate a draft (auto or guided); does NOT send
POST /api/emails/send   — save to emails_sent, send via Resend, update last_contact
"""

import os
from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from services.auth_service import get_current_company
from services.email_writer import draft_auto, draft_guided
from services.supabase_client import get_client
from services.tenancy import verify_candidate

router = APIRouter()


EmailType = Literal["rejection", "nudge", "update", "confirmation"]


class DraftRequest(BaseModel):
    candidate_id: str
    mode: Literal["auto", "guided"] = "auto"
    type: EmailType = "update"  # drives the auto-draft's intent + the subject
    note: Optional[str] = ""  # manager note (guided) or extra context (auto)


class SendRequest(BaseModel):
    candidate_id: str
    body: str
    type: EmailType = "update"


def _subject_for(email_type: str, job_title: str) -> str:
    return {
        "rejection": f"Your application for {job_title}",
        "nudge": f"Following up on your {job_title} application",
        "update": f"An update on your {job_title} application",
        "confirmation": f"Next steps for the {job_title} role",
    }.get(email_type, f"An update on your {job_title} application")


def _ai_note_context(sb, candidate_id: str) -> str:
    """Only notes explicitly marked as feedback feed the AI draft — regular notes
    are recruiter-only. If the `is_feedback` column isn't migrated yet, use nothing
    (privacy-safe: never leak recruiter notes into a candidate email)."""
    try:
        rows = (
            sb.table("notes")
            .select("body")
            .eq("candidate_id", candidate_id)
            .eq("is_feedback", True)
            .order("created_at")
            .execute()
        )
    except Exception:
        return ""
    return "\n".join(n["body"] for n in rows.data if n.get("body"))


def _candidate_with_job(candidate_id: str, user):
    verify_candidate(candidate_id, user)  # tenant guard: must belong to caller's company
    sb = get_client()
    row = (
        sb.table("candidates")
        .select("id, name, email, stage, jobs(title)")
        .eq("id", candidate_id)
        .limit(1)
        .execute()
    )
    if not row.data:
        raise HTTPException(status_code=404, detail="Candidate not found")
    return row.data[0]


@router.post("/draft", summary="Generate an email draft (does not send)")
def draft_email(body: DraftRequest, user=Depends(get_current_company)):
    sb = get_client()
    c = _candidate_with_job(body.candidate_id, user)
    job_title = (c.get("jobs") or {}).get("title", "the role")

    try:
        if body.mode == "guided":
            if not body.note:
                raise HTTPException(status_code=422, detail="Guided mode needs a note to rewrite")
            draft = draft_guided(c["name"], job_title, body.note)
        else:
            # Auto mode pulls the candidate's AI-visible notes (hidden notes excluded)
            # and appends any extra context typed into the composer.
            note_ctx = _ai_note_context(sb, body.candidate_id)
            combined = "\n".join(p for p in [note_ctx, body.note] if p and p.strip())
            draft = draft_auto(c["name"], job_title, c["stage"], combined, email_type=body.type)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Draft failed: {e}")

    return {"draft": draft}


@router.post("/send", summary="Send an email and log it")
def send_email(body: SendRequest, user=Depends(get_current_company)):
    sb = get_client()
    c = _candidate_with_job(body.candidate_id, user)
    job_title = (c.get("jobs") or {}).get("title", "the role")
    now = datetime.now(timezone.utc).isoformat()

    # Send via the centralized mailer (truthful boolean)
    from services.mailer import send_email as _send

    sent_via_resend = _send(
        to=c["email"], subject=_subject_for(body.type, job_title), text=body.body
    )

    # Log to emails_sent (append-only record)
    sb.table("emails_sent").insert(
        {
            "candidate_id": body.candidate_id,
            "type": body.type,
            "body": body.body,
            "approved_by": user["user_id"],
        }
    ).execute()

    # Update last_contact so ghost detection sees the touch
    sb.table("candidates").update({"last_contact": now}).eq("id", body.candidate_id).execute()

    return {"sent": sent_via_resend, "logged": True}


@router.get("/{candidate_id}", summary="List emails sent to a candidate (timeline)")
def list_emails(candidate_id: str, user=Depends(get_current_company)):
    sb = get_client()
    c = _candidate_with_job(candidate_id, user)
    job_title = (c.get("jobs") or {}).get("title", "the role")
    rows = (
        sb.table("emails_sent")
        .select("id, type, body, sent_at")
        .eq("candidate_id", candidate_id)
        .order("sent_at", desc=True)
        .execute()
    )
    # Subject isn't stored — derive it from type + job title (matches send logic).
    return [{**r, "subject": _subject_for(r["type"], job_title)} for r in rows.data]
