from fastapi import APIRouter, Depends, HTTPException
from models.schemas import JobCreate, JobStatus
from services.supabase_client import get_client
from services.auth_service import get_current_company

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
    row = sb.table("jobs").insert({
        "company_id": company_id,
        "title": body.title,
        "description": body.description,
        "status": body.status,
    }).execute()
    return row.data[0]


@router.get("/jobs", summary="List company jobs")
def list_jobs(user=Depends(get_current_company)):
    company_id = _company_id_for_user(user["user_id"])
    sb = get_client()
    rows = sb.table("jobs").select("*, candidates(count)").eq("company_id", company_id).execute()
    jobs = []
    for j in rows.data:
        count = j.pop("candidates", [{}])
        j["applicant_count"] = count[0].get("count", 0) if count else 0
        jobs.append(j)
    return jobs


@router.patch("/jobs/{job_id}/close", summary="Close a job")
def close_job(job_id: str, user=Depends(get_current_company)):
    company_id = _company_id_for_user(user["user_id"])
    sb = get_client()
    row = sb.table("jobs").update({"status": JobStatus.closed}).eq("id", job_id).eq("company_id", company_id).execute()
    if not row.data:
        raise HTTPException(status_code=404, detail="Job not found")
    return row.data[0]
