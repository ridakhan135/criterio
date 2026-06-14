"""
Public routes — no auth required.
POST /apply/:job_id  — submit application + upload CV
"""
import os
import uuid
from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from services.supabase_client import get_client

router = APIRouter()

MAX_CV_BYTES = 5 * 1024 * 1024   # 5 MB


@router.get("/status", summary="Public: look up application status by email")
def status_lookup(email: str):
    """
    Candidate-facing status check — no auth (simple email lookup for MVP).
    Returns each application's stage, last update, and job title.
    """
    sb = get_client()
    rows = (
        sb.table("candidates")
        .select("id, stage, last_contact, created_at, jobs(title)")
        .eq("email", email)
        .order("created_at", desc=True)
        .execute()
    )
    return rows.data


@router.post("/{job_id}", summary="Submit job application")
async def apply(
    job_id: str,
    name: str = Form(...),
    email: str = Form(...),
    cover_note: str = Form(""),
    cv: UploadFile = File(...),
):
    if cv.content_type != "application/pdf":
        raise HTTPException(status_code=422, detail="CV must be a PDF")

    data = await cv.read()
    if len(data) > MAX_CV_BYTES:
        raise HTTPException(status_code=422, detail="CV must be under 5 MB")

    sb = get_client()

    # Verify job exists and is open
    job = sb.table("jobs").select("id, title, status").eq("id", job_id).single().execute()
    if not job.data:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.data["status"] == "closed":
        raise HTTPException(status_code=410, detail="This role is no longer accepting applications")

    # Upload CV to Supabase Storage
    path = f"{job_id}/{uuid.uuid4()}.pdf"
    sb.storage.from_("cvs").upload(path, data, {"content-type": "application/pdf"})
    cv_url = sb.storage.from_("cvs").get_public_url(path)

    # Save candidate record
    candidate = sb.table("candidates").insert({
        "job_id": job_id,
        "name": name,
        "email": email,
        "cover_note": cover_note or None,
        "cv_url": cv_url,
        "stage": "applied",
    }).execute()

    _send_confirmation(email, name, job.data["title"])

    return {"message": "Application received", "candidate_id": candidate.data[0]["id"]}


def _send_confirmation(email: str, name: str, job_title: str):
    """Fire-and-forget confirmation email via Resend."""
    import httpx
    key = os.getenv("RESEND_API_KEY")
    if not key:
        return
    try:
        httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {key}"},
            json={
                "from": "Criterio <noreply@criterio.app>",
                "to": email,
                "subject": f"We received your application for {job_title}",
                "html": (
                    f"<p>Hi {name},</p>"
                    f"<p>Thanks for applying for <strong>{job_title}</strong>. "
                    "We'll be in touch with next steps.</p>"
                    "<p>— The Criterio team</p>"
                ),
            },
            timeout=5,
        )
    except Exception:
        pass   # email failure should never block the application
