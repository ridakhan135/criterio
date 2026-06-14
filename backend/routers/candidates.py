from fastapi import APIRouter, Depends, HTTPException
from models.schemas import StageUpdate, NoteIn
from services.supabase_client import get_client
from services.auth_service import get_current_company
from datetime import datetime, timezone

router = APIRouter()


@router.get("/candidates/{job_id}", summary="List candidates for a job")
def list_candidates(job_id: str, user=Depends(get_current_company)):
    sb = get_client()
    rows = sb.table("candidates").select("*").eq("job_id", job_id).order("created_at").execute()
    return rows.data


@router.get("/candidate/{candidate_id}/cv", summary="Get a signed URL for a candidate's CV")
def get_cv_url(candidate_id: str, user=Depends(get_current_company)):
    sb = get_client()
    row = sb.table("candidates").select("cv_url").eq("id", candidate_id).single().execute()
    if not row.data or not row.data.get("cv_url"):
        raise HTTPException(status_code=404, detail="No CV on file for this candidate")

    # Stored cv_url looks like .../storage/v1/object/public/cvs/<path>
    cv_url = row.data["cv_url"]
    marker = "/cvs/"
    if marker not in cv_url:
        raise HTTPException(status_code=400, detail="Unrecognised CV path")
    path = cv_url.split(marker, 1)[1].split("?", 1)[0]

    signed = sb.storage.from_("cvs").create_signed_url(path, 3600)  # 1-hour link
    return {"url": signed.get("signedURL") or signed.get("signedUrl")}


@router.patch("/candidates/{candidate_id}/stage", summary="Move candidate to new stage")
def update_stage(candidate_id: str, body: StageUpdate, user=Depends(get_current_company)):
    sb = get_client()

    # Fetch current stage for audit log
    current = sb.table("candidates").select("stage, job_id").eq("id", candidate_id).single().execute()
    if not current.data:
        raise HTTPException(status_code=404, detail="Candidate not found")

    from_stage = current.data["stage"]
    now = datetime.now(timezone.utc).isoformat()

    # Update candidate
    sb.table("candidates").update({
        "stage": body.stage,
        "last_contact": now,
    }).eq("id", candidate_id).execute()

    # Immutable audit trail
    sb.table("pipeline_events").insert({
        "candidate_id": candidate_id,
        "from_stage": from_stage,
        "to_stage": body.stage,
    }).execute()

    return {"candidate_id": candidate_id, "stage": body.stage}


@router.post("/candidates/{candidate_id}/notes", summary="Add a note to a candidate")
def add_note(candidate_id: str, body: NoteIn, user=Depends(get_current_company)):
    sb = get_client()
    row = sb.table("notes").insert({
        "candidate_id": candidate_id,
        "author_id": user["user_id"],
        "body": body.body,
    }).execute()
    return row.data[0]


@router.get("/candidates/{candidate_id}/notes", summary="Get candidate notes")
def get_notes(candidate_id: str, user=Depends(get_current_company)):
    sb = get_client()
    rows = sb.table("notes").select("*").eq("candidate_id", candidate_id).order("created_at").execute()
    return rows.data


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
