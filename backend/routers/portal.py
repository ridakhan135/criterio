"""
Candidate self-service portal — privacy-gated by a one-time code (OTP).

Flow:
  POST /api/portal/request-code  {email}          -> emails a 6-digit code
  POST /api/portal/verify        {email, code}    -> returns a short-lived token
  GET  /api/portal/applications  (Bearer token)   -> that email's applications,
                                                     with interview details + (only
                                                     at the interview stage) bookable slots
  POST /api/portal/book          (Bearer) {slot_id}

This replaces the old open `?email=` lookup so one person can't read another's
application status just by guessing their email.
"""

import os
import random
import time
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Header, HTTPException
from jose import JWTError, jwt
from pydantic import BaseModel, EmailStr

from routers.slots import BookIn, book_slot
from services.supabase_client import get_client

router = APIRouter()

OTP_TTL = 600  # 10 minutes
TOKEN_TTL = 60 * 60  # 1 hour
_SECRET = (
    os.getenv("SUPABASE_JWT_SECRET")
    or os.getenv("CANDIDATE_TOKEN_SECRET")
    or "dev-candidate-secret"
)
ACTIVE_STAGES = ["applied", "screen", "interview", "final", "offer"]

# In-memory OTP store: email -> (code, expires_at). Fine for short-lived codes.
_otps: dict = {}


class EmailIn(BaseModel):
    email: EmailStr


class VerifyIn(BaseModel):
    email: EmailStr
    code: str


class BookIn2(BaseModel):
    slot_id: str


def _issue_token(email: str) -> str:
    payload = {
        "email": email.lower(),
        "typ": "candidate",
        "exp": datetime.now(timezone.utc) + timedelta(seconds=TOKEN_TTL),
    }
    return jwt.encode(payload, _SECRET, algorithm="HS256")


def _email_from_token(authorization: str) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Sign in to view your applications")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, _SECRET, algorithms=["HS256"])
        if payload.get("typ") != "candidate":
            raise JWTError("wrong token type")
        return payload["email"]
    except JWTError:
        raise HTTPException(status_code=401, detail="Your session expired — request a new code")


@router.post("/request-code", summary="Email a one-time login code")
def request_code(body: EmailIn):
    email = body.email.lower()
    code = f"{random.randint(0, 999999):06d}"
    _otps[email] = (code, time.time() + OTP_TTL)

    # Send via the centralized mailer; if it didn't actually go out (dev / no key),
    # return the code so the flow stays testable.
    from services.mailer import send_email

    sent = send_email(
        to=email,
        subject="Your Criterio status code",
        text=f"Your code is {code}. It expires in 10 minutes.",
    )

    resp = {"message": "If you've applied, a code is on its way to your inbox."}
    if not sent:
        resp["dev_code"] = code  # no email actually delivered — surface for dev/testing
    return resp


@router.post("/verify", summary="Verify the code and start a session")
def verify(body: VerifyIn):
    email = body.email.lower()
    entry = _otps.get(email)
    if not entry or entry[0] != body.code.strip() or entry[1] < time.time():
        raise HTTPException(status_code=401, detail="Invalid or expired code")
    _otps.pop(email, None)
    return {"token": _issue_token(email)}


@router.get("/applications", summary="The signed-in candidate's applications")
def applications(authorization: str = Header(default="")):
    email = _email_from_token(authorization)
    sb = get_client()

    cands = (
        sb.table("candidates")
        .select("id, stage, last_contact, created_at, job_id, jobs(title)")
        .eq("email", email)
        .order("created_at", desc=True)
        .execute()
    ).data

    out = []
    for c in cands:
        stage = c["stage"]
        item = {
            "id": c["id"],
            "job_id": c["job_id"],
            "job_title": (c.get("jobs") or {}).get("title", "the role"),
            "stage": stage,
            "created_at": c["created_at"],
            "last_contact": c.get("last_contact"),
            "interview": None,
            "can_book": False,
            "can_reschedule": False,
            "slots": [],
        }

        # Their booked interview (if any)
        booked = (
            sb.table("interview_slots")
            .select("id, starts_at, duration_min")
            .eq("candidate_id", c["id"])
            .eq("booked", True)
            .limit(1)
            .execute()
        ).data
        if booked:
            item["interview"] = {
                "slot_id": booked[0]["id"],
                "starts_at": booked[0]["starts_at"],
                "duration_min": booked[0].get("duration_min", 30),
            }

        # Offer open slots when they can book (interview stage, no booking yet)
        # OR reschedule (already booked). Pick a slot only at the interview stage.
        if (stage == "interview" and not booked) or booked:
            now = datetime.now(timezone.utc).isoformat()
            open_slots = (
                sb.table("interview_slots")
                .select("id, starts_at, duration_min")
                .eq("job_id", c["job_id"])
                .eq("booked", False)
                .gt("starts_at", now)
                .order("starts_at")
                .execute()
            ).data
            item["slots"] = open_slots
            if booked:
                item["can_reschedule"] = True
            else:
                item["can_book"] = True

        out.append(item)
    return out


@router.post("/book", summary="Book an interview slot (token-gated)")
def book(body: BookIn2, authorization: str = Header(default="")):
    email = _email_from_token(authorization)
    sb = get_client()

    slot = (
        sb.table("interview_slots")
        .select("job_id, booked")
        .eq("id", body.slot_id)
        .limit(1)
        .execute()
        .data
    )
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")

    # The candidate must own an application (by email) for this slot's job.
    cand = (
        sb.table("candidates")
        .select("id, stage")
        .eq("email", email)
        .eq("job_id", slot[0]["job_id"])
        .limit(1)
        .execute()
    ).data
    if not cand:
        raise HTTPException(status_code=403, detail="This slot isn't for one of your applications")
    if cand[0]["stage"] != "interview":
        raise HTTPException(
            status_code=409, detail="Interview booking isn't open for this application yet"
        )

    # Reuse the existing booking logic (handles race conditions + ICS emails).
    return book_slot(body.slot_id, BookIn(candidate_id=cand[0]["id"]))


class RescheduleIn(BaseModel):
    new_slot_id: str


@router.post("/reschedule", summary="Move an existing interview to a new slot")
def reschedule(body: RescheduleIn, authorization: str = Header(default="")):
    email = _email_from_token(authorization)
    sb = get_client()

    new_slot = (
        sb.table("interview_slots")
        .select("job_id")
        .eq("id", body.new_slot_id)
        .limit(1)
        .execute()
        .data
    )
    if not new_slot:
        raise HTTPException(status_code=404, detail="Slot not found")

    cand = (
        sb.table("candidates")
        .select("id")
        .eq("email", email)
        .eq("job_id", new_slot[0]["job_id"])
        .limit(1)
        .execute()
    ).data
    if not cand:
        raise HTTPException(status_code=403, detail="This slot isn't for one of your applications")
    cid = cand[0]["id"]

    # Their current booking (for this job) — must exist to "reschedule".
    old = (
        sb.table("interview_slots")
        .select("id")
        .eq("candidate_id", cid)
        .eq("booked", True)
        .limit(1)
        .execute()
    ).data
    if not old:
        raise HTTPException(status_code=409, detail="You don't have an interview to reschedule")

    # Book the new slot first (raises 409 if it was just taken — old stays intact).
    result = book_slot(body.new_slot_id, BookIn(candidate_id=cid))

    # New booking succeeded — release the old slot.
    if old[0]["id"] != body.new_slot_id:
        sb.table("interview_slots").update({"booked": False, "candidate_id": None}).eq(
            "id", old[0]["id"]
        ).execute()

    return {**result, "rescheduled": True}
