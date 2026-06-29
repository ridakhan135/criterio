"""
Interview slot management.

POST   /api/slots                 — manager creates a slot (auth required)
GET    /api/slots/{job_id}        — list unbooked slots (public, no auth)
PATCH  /api/slots/{slot_id}/book  — candidate books a slot (public)
DELETE /api/slots/{slot_id}       — manager removes a slot (auth required)
GET    /api/slots/{job_id}/all    — manager sees all slots (auth required)
"""

import os
from datetime import datetime, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from services.auth_service import get_current_company
from services.ics_builder import build_ics
from services.supabase_client import get_client
from services.tenancy import verify_job

router = APIRouter()


class SlotIn(BaseModel):
    job_id: str
    starts_at: str  # ISO-8601 UTC e.g. "2024-09-01T10:00:00Z"
    duration_mins: int = 30


class BookIn(BaseModel):
    candidate_id: str


def _manager_email_for_job(sb, job_id: str):
    """Resolve the hiring manager's email: job -> company -> auth user. Best-effort."""
    try:
        job = sb.table("jobs").select("company_id").eq("id", job_id).limit(1).execute()
        if not job.data:
            return None
        company = (
            sb.table("companies")
            .select("user_id")
            .eq("id", job.data[0]["company_id"])
            .limit(1)
            .execute()
        )
        if not company.data or not company.data[0].get("user_id"):
            return None
        user = sb.auth.admin.get_user_by_id(company.data[0]["user_id"])
        return getattr(getattr(user, "user", None), "email", None)
    except Exception:
        return None


def _send_ics_email(to: str, subject: str, ics_content: str, body_text: str):
    """Send a calendar invite. Returns True only if actually delivered."""
    from services.mailer import send_email

    return send_email(to=to, subject=subject, text=body_text, ics=ics_content)


# The DB column is `duration_min` (singular); the API/frontend use `duration_mins`.
# PostgREST aliasing (`duration_mins:duration_min`) maps it on read.
@router.post("", summary="Create an interview slot")
def create_slot(body: SlotIn, user=Depends(get_current_company)):
    verify_job(body.job_id, user)
    sb = get_client()
    row = (
        sb.table("interview_slots")
        .insert(
            {
                "job_id": body.job_id,
                "starts_at": body.starts_at,
                "duration_min": body.duration_mins,
                "booked": False,
            }
        )
        .execute()
    )
    return row.data[0]


@router.get("/{job_id}", summary="List unbooked slots for a job (public)")
def list_slots(job_id: str):
    sb = get_client()
    rows = (
        sb.table("interview_slots")
        .select("id, starts_at, duration_mins:duration_min")
        .eq("job_id", job_id)
        .eq("booked", False)
        .gte("starts_at", datetime.now(timezone.utc).isoformat())
        .order("starts_at")
        .execute()
    )
    return rows.data


@router.get("/{job_id}/all", summary="Manager: all slots (booked + open)")
def list_all_slots(job_id: str, user=Depends(get_current_company)):
    verify_job(job_id, user)
    sb = get_client()
    rows = (
        sb.table("interview_slots")
        .select(
            "id, starts_at, duration_mins:duration_min, booked, candidate_id, candidates(name, email)"
        )
        .eq("job_id", job_id)
        .order("starts_at")
        .execute()
    )
    return rows.data


@router.patch("/{slot_id}/book", summary="Candidate books a slot")
def book_slot(slot_id: str, body: BookIn):
    sb = get_client()

    slot = sb.table("interview_slots").select("*").eq("id", slot_id).execute()
    if not slot.data:
        raise HTTPException(status_code=404, detail="Slot not found")
    slot_row = slot.data[0]
    if slot_row["booked"]:
        raise HTTPException(status_code=409, detail="Slot already booked")

    # The candidate must exist AND belong to the same job as the slot — otherwise
    # anyone could consume a company's slot on behalf of an arbitrary/foreign candidate.
    cand_check = (
        sb.table("candidates").select("id, job_id").eq("id", body.candidate_id).limit(1).execute()
    )
    if not cand_check.data or cand_check.data[0]["job_id"] != slot_row["job_id"]:
        raise HTTPException(status_code=403, detail="This booking link is not valid for this role")

    # Conditional update guards against two candidates booking the same slot at once
    updated = (
        sb.table("interview_slots")
        .update({"booked": True, "candidate_id": body.candidate_id})
        .eq("id", slot_id)
        .eq("booked", False)
        .execute()
    )
    if not updated.data:
        raise HTTPException(status_code=409, detail="Slot already booked")

    duration = slot_row["duration_min"]

    # Fetch candidate + job details for ICS emails
    candidate = (
        sb.table("candidates")
        .select("name, email, jobs(title)")
        .eq("id", body.candidate_id)
        .execute()
    )
    if not candidate.data:
        return {
            "booked": True,
            "starts_at": slot_row["starts_at"],
            "duration_mins": duration,
            "invite_sent": False,
        }

    c = candidate.data[0]
    job_title = (c.get("jobs") or {}).get("title", "Interview")
    starts_at = datetime.fromisoformat(slot_row["starts_at"].replace("Z", "+00:00"))

    summary = f"Interview: {job_title}"
    description = f"Your interview for {job_title} has been confirmed."
    ics = build_ics(
        summary=summary,
        starts_at=starts_at,
        duration_mins=duration,
        description=description,
        uid=f"slot-{slot_id}",
        attendee_email=c["email"],
    )

    # Send the .ics to the candidate AND the hiring manager
    invite_sent = _send_ics_email(
        c["email"], f"Interview confirmed — {job_title}", ics, description
    )

    manager_email = _manager_email_for_job(sb, slot_row["job_id"])
    if manager_email:
        mgr_body = f"{c['name']} has booked an interview for {job_title}."
        mgr_ics = build_ics(
            summary=f"Interview with {c['name']}: {job_title}",
            starts_at=starts_at,
            duration_mins=duration,
            description=mgr_body,
            uid=f"slot-{slot_id}-mgr",
            attendee_email=manager_email,
        )
        _send_ics_email(
            manager_email, f"{c['name']} booked an interview — {job_title}", mgr_ics, mgr_body
        )

    return {
        "booked": True,
        "starts_at": slot_row["starts_at"],
        "duration_mins": duration,
        "invite_sent": invite_sent,
    }


@router.delete("/{slot_id}", summary="Manager removes a slot")
def delete_slot(slot_id: str, user=Depends(get_current_company)):
    sb = get_client()
    slot = sb.table("interview_slots").select("job_id").eq("id", slot_id).limit(1).execute().data
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
    verify_job(slot[0]["job_id"], user)  # only delete slots on your own jobs
    sb.table("interview_slots").delete().eq("id", slot_id).execute()
    return {"deleted": True}
