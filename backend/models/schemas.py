from pydantic import BaseModel, EmailStr
from typing import Optional
from enum import Enum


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


# ── Candidates ────────────────────────────────────────────────────────────────

class ApplicationIn(BaseModel):
    name: str
    email: EmailStr
    cover_note: Optional[str] = None


class StageUpdate(BaseModel):
    stage: CandidateStage


class NoteIn(BaseModel):
    body: str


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
