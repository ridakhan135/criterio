"""
AI email drafting via Groq.
Two modes:
  - auto:   given JD + candidate + stage notes, draft a warm personal email
  - guided: manager writes a rough note, AI rewrites it as a polished email
"""
import os
import httpx

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"

AUTO_SYSTEM = """You are a thoughtful hiring manager writing to a job candidate.
Write a warm, personal, and respectful email that fulfils the stated email intent
exactly. Be specific and human, never robotic or generic. Keep it concise (under
150 words). Do not invent facts — only use the details provided. Output only the
email body — no subject line, no placeholders like [Name] (use the real name provided)."""

# Explicit, type-driven intent so the email's purpose never depends on guessing
# from the pipeline stage.
INTENT = {
    "rejection": (
        "This is a REJECTION — the candidate will NOT be moving forward. Be kind, "
        "warm, and encouraging, and include one genuine, constructive piece of "
        "feedback drawn only from the notes (do not invent any)."
    ),
    "nudge": (
        "This is a gentle follow-up / nudge to re-engage the candidate or request a "
        "reply. Keep it light, friendly, and low-pressure."
    ),
    "update": (
        "This is a status update to keep the candidate informed and engaged about "
        "where things stand in the process."
    ),
    "confirmation": (
        "This confirms a positive next step (e.g. advancing them or scheduling). Be "
        "warm and clear about what happens next."
    ),
}

GUIDED_SYSTEM = """You are an editor that rewrites a hiring manager's rough notes into
a warm, professional email to a job candidate. Preserve the manager's intent and any
specific details. Keep it concise and human. Output only the email body — no subject
line, no bracketed placeholders (use the real name provided)."""


def _call_groq(system: str, user: str) -> str:
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is not set")
    model = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")

    resp = httpx.post(
        GROQ_URL,
        headers={"Authorization": f"Bearer {api_key}"},
        json={
            "model": model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "temperature": 0.6,
        },
        timeout=60,
    )
    resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"].strip()


def draft_auto(candidate_name: str, job_title: str, stage: str, notes: str = "",
               email_type: str = "update") -> str:
    intent = INTENT.get(email_type, INTENT["update"])
    user = (
        f"Candidate name: {candidate_name}\n"
        f"Role: {job_title}\n"
        f"Email intent: {intent}\n"
        f"Current pipeline stage (context only): {stage}\n"
        f"Manager notes about this candidate: {notes or '(none)'}\n\n"
        "Write the email now, following the stated intent exactly."
    )
    return _call_groq(AUTO_SYSTEM, user)


def draft_guided(candidate_name: str, job_title: str, rough_note: str) -> str:
    user = (
        f"Candidate name: {candidate_name}\n"
        f"Role: {job_title}\n"
        f"Manager's rough note to rewrite:\n{rough_note}\n\n"
        "Rewrite it as a polished email now."
    )
    return _call_groq(GUIDED_SYSTEM, user)
