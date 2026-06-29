"""
Public routes — no auth required.
POST /apply/:job_id  — submit application + upload CV
"""

import os
import re
import uuid
from html import escape

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from services.supabase_client import get_client

router = APIRouter()

MAX_CV_BYTES = 5 * 1024 * 1024  # 5 MB
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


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
    name = (name or "").strip()
    email = (email or "").strip()
    if not name:
        raise HTTPException(status_code=422, detail="Name is required")
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=422, detail="Please enter a valid email address")

    # Validate the PDF by magic bytes, not the client-supplied content_type
    data = await cv.read()
    if not data:
        raise HTTPException(status_code=422, detail="CV file is empty")
    if len(data) > MAX_CV_BYTES:
        raise HTTPException(status_code=422, detail="CV must be under 5 MB")
    if not data.startswith(b"%PDF"):
        raise HTTPException(status_code=422, detail="CV must be a PDF")

    sb = get_client()

    # Verify job exists and is open (.limit(1), not .single(), so a missing job is a clean 404)
    job = sb.table("jobs").select("id, title, status").eq("id", job_id).limit(1).execute()
    if not job.data:
        raise HTTPException(status_code=404, detail="Job not found")
    job_row = job.data[0]
    if job_row["status"] == "closed":
        raise HTTPException(status_code=410, detail="This role is no longer accepting applications")

    # Upload CV to Supabase Storage
    path = f"{job_id}/{uuid.uuid4()}.pdf"
    sb.storage.from_("cvs").upload(path, data, {"content-type": "application/pdf"})
    cv_url = sb.storage.from_("cvs").get_public_url(path)

    # Save candidate record
    candidate = (
        sb.table("candidates")
        .insert(
            {
                "job_id": job_id,
                "name": name,
                "email": email,
                "cover_note": cover_note or None,
                "cv_url": cv_url,
                "stage": "applied",
            }
        )
        .execute()
    )

    candidate_id = candidate.data[0]["id"]
    duplicate = None

    # Best-effort: embed the CV for semantic matching + duplicate detection.
    # Never block the application (e.g. if the pgvector migration isn't run yet).
    try:
        from services import embeddings as emb
        from services.cv_extractor import extract_text_from_bytes

        cv_text = extract_text_from_bytes(data) or f"{name}\n{cover_note or ''}"
        vec = emb.embed_text(cv_text)
        if vec:
            sb.table("candidates").update({"embedding": emb.to_pgvector(vec)}).eq(
                "id", candidate_id
            ).execute()
            duplicate = _flag_duplicate(sb, candidate_id, vec, job_row, email)
    except Exception:
        pass

    # Best-effort: cache the structured CV parse so the pipeline never re-parses
    # this PDF on load. Harmless no-op if the `parsed` column isn't migrated yet.
    try:
        from services.cv_extractor import extract_text_from_bytes
        from services.cv_parser import parse_text

        parsed = parse_text(extract_text_from_bytes(data) or "")
        sb.table("candidates").update({"parsed": parsed}).eq("id", candidate_id).execute()
    except Exception:
        pass

    _send_confirmation(email, name, job_row["title"])

    return {"message": "Application received", "candidate_id": candidate_id, "duplicate": duplicate}


# Cosine similarity above which two CVs almost certainly belong to the same person.
DEDUP_THRESHOLD = 0.97


def _flag_duplicate(sb, candidate_id: str, vec, job_row: dict, email: str):
    """Detect whether this applicant is a likely duplicate of an existing
    candidate at the same company. If so, drop a hidden recruiter-only note on
    the new candidate so the hiring team sees it. Returns dup info or None."""
    from services import embeddings as emb

    company = sb.table("jobs").select("company_id").eq("id", job_row["id"]).limit(1).execute().data
    if not company:
        return None
    job_ids = [
        j["id"]
        for j in sb.table("jobs")
        .select("id")
        .eq("company_id", company[0]["company_id"])
        .execute()
        .data
    ]

    existing = (
        sb.table("candidates")
        .select("id, name, email, job_id, embedding")
        .in_("job_id", job_ids)
        .neq("id", candidate_id)
        .execute()
        .data
    )

    best = None
    for e in existing:
        ev = emb.from_pgvector(e.get("embedding"))
        if not ev:
            continue
        # An exact email match is a definite duplicate regardless of CV wording.
        sim = emb.cosine(vec, ev)
        if e.get("email", "").lower() == email.lower():
            sim = max(sim, 1.0)
        if sim >= DEDUP_THRESHOLD and (best is None or sim > best[1]):
            best = (e, sim)

    if not best:
        return None

    e, sim = best
    jt = sb.table("jobs").select("title").eq("id", e["job_id"]).limit(1).execute().data
    other_role = jt[0]["title"] if jt else "another role"
    note_body = (
        f"⚠ Possible duplicate applicant — {emb.match_pct(sim)}% similar to "
        f"{e['name']} ({e['email']}), who applied for “{other_role}”."
    )
    payload = {"candidate_id": candidate_id, "author_id": None, "body": note_body, "hidden": True}
    try:
        sb.table("notes").insert(payload).execute()
    except Exception:
        payload.pop("hidden", None)  # `hidden` column not migrated yet
        try:
            sb.table("notes").insert(payload).execute()
        except Exception:
            pass
    return {"name": e["name"], "match_pct": emb.match_pct(sim), "other_role": other_role}


def _send_confirmation(email: str, name: str, job_title: str):
    """Fire-and-forget confirmation email. Never blocks the application."""
    from services.mailer import send_email

    # Escape user-supplied values so a name/title can't inject HTML into the email
    safe_name = escape(name)
    safe_title = escape(job_title)
    send_email(
        to=email,
        subject=f"We received your application for {job_title}",
        html=(
            f"<p>Hi {safe_name},</p>"
            f"<p>Thanks for applying for <strong>{safe_title}</strong>. "
            "We'll be in touch with next steps.</p>"
            "<p>— The Criterio team</p>"
        ),
    )
