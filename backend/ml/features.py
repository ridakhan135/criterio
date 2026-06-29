"""
Feature engineering for the hire-likelihood model.

Features are intentionally simple and computable from data we already store,
so the same builder works for both offline training and online prediction.
"""

from typing import List, Optional

import numpy as np

from services import embeddings as emb
from services.cv_parser import parse_cv

# Order matters — training and prediction must use the same layout.
FEATURE_NAMES: List[str] = [
    "ai_score",
    "match_pct",
    "has_cv",
    "cover_note_len",
    "years_experience",
    "seniority_rank",
    "skill_count",
]

SENIORITY_RANK = {
    None: 0,
    "Intern": 1,
    "Junior": 2,
    "Mid": 3,
    "Senior": 4,
    "Staff": 5,
    "Lead": 5,
    "Principal": 6,
    "Manager": 6,
    "Head": 7,
    "Director": 7,
    "VP": 8,
    "C-level": 9,
}

# Binary label definition: did the candidate reach a positive terminal outcome?
#   offer    -> 1 (positive)
#   rejected -> 0 (negative)
# In-progress stages are unlabeled and excluded from training.
POSITIVE_STAGES = {"offer"}
NEGATIVE_STAGES = {"rejected"}


def match_pct_for(cand_embedding, job_embedding) -> Optional[float]:
    """Embedding CV<->JD match %, or None if either embedding is missing."""
    cv = emb.from_pgvector(cand_embedding)
    jd = emb.from_pgvector(job_embedding)
    if not cv or not jd:
        return None
    return float(emb.match_pct(emb.cosine(jd, cv)))


def candidate_features(candidate: dict, job_embedding=None) -> List[float]:
    """Build a feature row (raw; missing values as np.nan for the imputer)."""
    ai = candidate.get("ai_score")
    mpct = match_pct_for(candidate.get("embedding"), job_embedding)

    parsed = {"years_experience": None, "seniority": None, "skills": []}
    if candidate.get("cv_url"):
        try:
            parsed = parse_cv(candidate["cv_url"])
        except Exception:
            pass
    yrs = parsed.get("years_experience")

    return [
        float(ai) if ai is not None else np.nan,
        float(mpct) if mpct is not None else np.nan,
        1.0 if candidate.get("cv_url") else 0.0,
        float(len(candidate.get("cover_note") or "")),
        float(yrs) if yrs is not None else np.nan,
        float(SENIORITY_RANK.get(parsed.get("seniority"), 0)),
        float(len(parsed.get("skills") or [])),
    ]


def label_for(stage: str) -> Optional[int]:
    if stage in POSITIVE_STAGES:
        return 1
    if stage in NEGATIVE_STAGES:
        return 0
    return None
