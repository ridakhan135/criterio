"""
Multi-tenant ownership guards.

The backend uses the Supabase service-role key, which BYPASSES Row-Level Security.
So tenant isolation must be enforced in application code: every authenticated
endpoint that takes a job_id / candidate_id / slot_id must confirm the resource
belongs to the caller's company before reading or mutating it.
"""

from fastapi import HTTPException

from services.supabase_client import get_client


def company_id_for_user(user_id: str) -> str:
    """The caller's company id (auto-creates the profile on first use)."""
    sb = get_client()
    row = sb.table("companies").select("id").eq("user_id", user_id).execute()
    if row.data:
        return row.data[0]["id"]
    created = sb.table("companies").insert({"user_id": user_id}).execute()
    return created.data[0]["id"]


def company_job_ids(user) -> list:
    sb = get_client()
    cid = company_id_for_user(user["user_id"])
    return [j["id"] for j in sb.table("jobs").select("id").eq("company_id", cid).execute().data]


def verify_job(job_id: str, user) -> str:
    """404 unless job_id belongs to the caller's company."""
    if job_id not in set(company_job_ids(user)):
        raise HTTPException(status_code=404, detail="Job not found")
    return job_id


def verify_candidate(candidate_id: str, user) -> dict:
    """404 unless the candidate belongs to one of the caller's jobs.
    Returns the candidate's {id, job_id} so callers can avoid a second fetch."""
    sb = get_client()
    row = sb.table("candidates").select("id, job_id").eq("id", candidate_id).limit(1).execute().data
    if not row or row[0]["job_id"] not in set(company_job_ids(user)):
        raise HTTPException(status_code=404, detail="Candidate not found")
    return row[0]
