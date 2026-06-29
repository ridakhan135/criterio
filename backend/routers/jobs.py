from fastapi import APIRouter, Depends, HTTPException

from models.schemas import JobCreate, JobStatus, JobUpdate
from services.auth_service import get_current_company
from services.supabase_client import get_client

router = APIRouter()


def _company_id_for_user(user_id: str) -> str:
    sb = get_client()
    row = sb.table("companies").select("id").eq("user_id", user_id).execute()
    if row.data:
        return row.data[0]["id"]
    # Auto-create the company profile if it doesn't exist yet
    created = sb.table("companies").insert({"user_id": user_id}).execute()
    return created.data[0]["id"]


@router.post("/jobs", summary="Create a job")
def create_job(body: JobCreate, user=Depends(get_current_company)):
    company_id = _company_id_for_user(user["user_id"])
    sb = get_client()
    row = (
        sb.table("jobs")
        .insert(
            {
                "company_id": company_id,
                "title": body.title,
                "description": body.description,
                "status": body.status,
            }
        )
        .execute()
    )
    job = row.data[0]

    # Best-effort: embed the JD for semantic matching (non-blocking).
    try:
        from services import embeddings as emb

        vec = emb.embed_text(f"{body.title}\n\n{body.description}")
        if vec:
            sb.table("jobs").update({"embedding": emb.to_pgvector(vec)}).eq(
                "id", job["id"]
            ).execute()
    except Exception:
        pass

    return job


@router.get("/jobs", summary="List company jobs")
def list_jobs(user=Depends(get_current_company)):
    company_id = _company_id_for_user(user["user_id"])
    sb = get_client()
    rows = (
        sb.table("jobs")
        .select("id, company_id, title, description, status, created_at, candidates(count)")
        .eq("company_id", company_id)
        .execute()
    )
    jobs = []
    for j in rows.data:
        count = j.pop("candidates", [{}])
        j["applicant_count"] = count[0].get("count", 0) if count else 0
        jobs.append(j)
    return jobs


@router.get("/jobs/{job_id}", summary="Get a single job")
def get_job(job_id: str, user=Depends(get_current_company)):
    company_id = _company_id_for_user(user["user_id"])
    sb = get_client()
    row = (
        sb.table("jobs")
        .select("*")
        .eq("id", job_id)
        .eq("company_id", company_id)
        .limit(1)
        .execute()
    )
    if not row.data:
        raise HTTPException(status_code=404, detail="Job not found")
    return row.data[0]


@router.patch("/jobs/{job_id}", summary="Update a job (title / description / status)")
def update_job(job_id: str, body: JobUpdate, user=Depends(get_current_company)):
    company_id = _company_id_for_user(user["user_id"])
    updates = {}
    if body.title is not None:
        updates["title"] = body.title
    if body.description is not None:
        updates["description"] = body.description
    if body.status is not None:
        updates["status"] = body.status.value
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")

    sb = get_client()
    row = sb.table("jobs").update(updates).eq("id", job_id).eq("company_id", company_id).execute()
    if not row.data:
        raise HTTPException(status_code=404, detail="Job not found")
    return row.data[0]


@router.patch("/jobs/{job_id}/close", summary="Close a job")
def close_job(job_id: str, user=Depends(get_current_company)):
    company_id = _company_id_for_user(user["user_id"])
    sb = get_client()
    row = (
        sb.table("jobs")
        .update({"status": JobStatus.closed})
        .eq("id", job_id)
        .eq("company_id", company_id)
        .execute()
    )
    if not row.data:
        raise HTTPException(status_code=404, detail="Job not found")
    return row.data[0]
