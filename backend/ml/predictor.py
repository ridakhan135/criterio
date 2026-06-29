"""
Serving side of the hire-likelihood model — loads the trained artifact and
scores a candidate. The artifact is lazy-loaded once per process (and can be
reloaded after retraining via `reload_model()`).
"""

import os
from functools import lru_cache
from typing import Optional

import joblib
import numpy as np

from ml.features import candidate_features

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(HERE, "model.joblib")


class ModelNotTrained(Exception):
    pass


@lru_cache(maxsize=1)
def _load():
    if not os.path.exists(MODEL_PATH):
        raise ModelNotTrained("No trained model yet — run POST /api/ml/train")
    return joblib.load(MODEL_PATH)


def reload_model():
    _load.cache_clear()


def is_trained() -> bool:
    return os.path.exists(MODEL_PATH)


def predict(candidate: dict, job_embedding=None) -> dict:
    """Return P(offer) for a candidate plus a friendly label."""
    artifact = _load()
    pipe = artifact["pipeline"]
    x = np.array([candidate_features(candidate, job_embedding)], dtype=float)
    proba = float(pipe.predict_proba(x)[0, 1])
    pct = round(proba * 100)
    band = "high" if pct >= 66 else "medium" if pct >= 33 else "low"
    return {
        "hire_likelihood": round(proba, 4),
        "percent": pct,
        "band": band,
        "model_trained_at": artifact["meta"].get("trained_at"),
        "using_synthetic": artifact["meta"].get("using_synthetic"),
    }
