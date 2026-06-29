from enum import Enum
from typing import Optional

from pydantic import BaseModel, EmailStr


class JobStatus(str, Enum):
    open = "open"
    closed = "closed"


class CandidateStage(str, Enum):
    applied = "applied"
    screen = "screen"
    interview = "interview"
    final = "final"
    offer = "offer"
    rejected = "rejected"


# ── Jobs ──────────────────────────────────────────────────────────────────────


class JobCreate(BaseModel):
    title: str
    description: str
    status: JobStatus = JobStatus.open


class JobOut(BaseModel):
    id: str
    title: str
    description: str
    status: JobStatus
    applicant_count: int = 0
    created_at: str


class JobUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[JobStatus] = None


# ── Candidates ────────────────────────────────────────────────────────────────


class ApplicationIn(BaseModel):
    name: str
    email: EmailStr
    cover_note: Optional[str] = None


class StageUpdate(BaseModel):
    stage: CandidateStage


class NoteIn(BaseModel):
    body: str
    is_feedback: bool = (
        False  # True = feedback used for AI email drafting; default note is recruiter-only
    )


class ScoreOverride(BaseModel):
    score: int
    note: str  # required reason — logged to the audit trail


class CandidateOut(BaseModel):
    id: str
    job_id: str
    name: str
    email: str
    cv_url: Optional[str]
    cover_note: Optional[str]
    ai_score: Optional[int]
    stage: CandidateStage
    last_contact: Optional[str]
    created_at: str
