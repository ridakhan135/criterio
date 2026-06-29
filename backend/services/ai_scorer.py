"""
AI CV scoring via Groq (free tier, OpenAI-compatible API).

Returns a structured result: {score: int, reasoning: str, gaps: [str]}.
The provider is isolated here so it can be swapped (Claude, Gemini, etc.)
without touching the routes.
"""

import json
import os

import httpx

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"

SYSTEM_PROMPT = """You are an expert technical recruiter screening a CV against a job description.

Score how well the candidate matches the role from 0 to 100, where:
- 0-39  = weak match (missing most core requirements)
- 40-69 = partial match (has some requirements, notable gaps)
- 70-100 = strong match (meets most or all core requirements)

Be fair and evidence-based. Judge only on skills, experience, and qualifications
relevant to the job description. Do NOT consider name, gender, age, ethnicity,
nationality, or any protected characteristic.

Respond with ONLY a JSON object, no markdown, in exactly this shape:
{"score": <int 0-100>, "reasoning": "<2-3 sentence justification>", "gaps": ["<gap1>", "<gap2>"]}"""


def score_cv(jd_text: str, cv_text: str) -> dict:
    """Call Groq to score a CV against a job description."""
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is not set")

    model = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")

    user_prompt = (
        f"JOB DESCRIPTION:\n{jd_text[:6000]}\n\n"
        f"CANDIDATE CV:\n{cv_text[:8000]}\n\n"
        "Score this candidate now."
    )

    resp = httpx.post(
        GROQ_URL,
        headers={"Authorization": f"Bearer {api_key}"},
        json={
            "model": model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
        },
        timeout=60,
    )
    resp.raise_for_status()
    content = resp.json()["choices"][0]["message"]["content"]

    data = json.loads(content)
    score = int(data.get("score", 0))
    score = max(0, min(100, score))  # clamp
    return {
        "score": score,
        "reasoning": data.get("reasoning", ""),
        "gaps": data.get("gaps", []),
        "model_version": model,
    }


def _groq_json(system: str, user: str, temperature: float = 0.3) -> dict:
    """Call Groq expecting a JSON object back. Shared by summary + compare."""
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
            "temperature": temperature,
            "response_format": {"type": "json_object"},
        },
        timeout=60,
    )
    resp.raise_for_status()
    return json.loads(resp.json()["choices"][0]["message"]["content"])


SUMMARY_SYSTEM = """You are an expert technical recruiter summarising a candidate's CV
against a specific job description for a busy hiring manager. Be concise and evidence-based.
Judge only skills, experience, and qualifications — never name, gender, age, ethnicity,
nationality, or any protected characteristic.

Respond with ONLY a JSON object, no markdown, in exactly this shape:
{"summary": "<2-3 sentence overview of fit>", "strengths": ["<s1>", "<s2>", "<s3>"], "gaps": ["<g1>", "<g2>"]}"""


def summarize_cv(jd_text: str, cv_text: str) -> dict:
    user = (
        f"JOB DESCRIPTION:\n{jd_text[:6000]}\n\n"
        f"CANDIDATE CV:\n{cv_text[:8000]}\n\n"
        "Summarise this candidate's fit now."
    )
    data = _groq_json(SUMMARY_SYSTEM, user)
    return {
        "summary": data.get("summary", ""),
        "strengths": data.get("strengths", []),
        "gaps": data.get("gaps", []),
        "model_version": os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile"),
    }


COMPARE_SYSTEM = """You are an expert technical recruiter comparing candidates for the SAME role.
Be fair and evidence-based. Judge only skills, experience, and qualifications — never name,
gender, age, ethnicity, nationality, or any protected characteristic.

Respond with ONLY a JSON object, no markdown, in exactly this shape:
{"verdict": "<2-3 sentences on who stands out for this role and why>",
 "candidates": [{"name": "<name>", "fit": "strong|partial|weak",
   "strengths": ["<s1>", "<s2>"], "gaps": ["<g1>", "<g2>"]}]}"""


def compare_candidates(jd_text: str, candidates: list) -> dict:
    """candidates: list of {name, cv_text, score}."""
    blocks = []
    for i, c in enumerate(candidates, 1):
        score = c.get("score")
        blocks.append(
            f"--- CANDIDATE {i}: {c['name']} (AI score: {score if score is not None else 'n/a'}) ---\n"
            f"{(c.get('cv_text') or '(no CV text available)')[:4500]}"
        )
    user = (
        f"JOB DESCRIPTION:\n{jd_text[:5000]}\n\n"
        + "\n\n".join(blocks)
        + "\n\nCompare these candidates for this role now. Keep one entry per candidate, same names."
    )
    data = _groq_json(COMPARE_SYSTEM, user)
    return {
        "verdict": data.get("verdict", ""),
        "candidates": data.get("candidates", []),
        "model_version": os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile"),
    }
