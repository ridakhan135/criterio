"""
Offline training pipeline for the hire-likelihood model.

Target: P(candidate reaches an offer) — offer=1, rejected=0.

Cold-start strategy: a brand-new product has almost no labeled outcomes, so we
train on whatever REAL labeled candidates exist and TOP UP with synthetic data
generated from a known latent function. As real outcomes accumulate, the real
share grows and the synthetic share shrinks (set MIN_REAL high to drop synthetic
entirely once you have enough). The artifact records how much of each was used.

Run from the backend/ directory:
    ./venv/bin/python -m ml.train
"""

import json
import os
from datetime import datetime, timezone

import joblib
import numpy as np
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from ml.features import FEATURE_NAMES, candidate_features, label_for
from services.supabase_client import get_client

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(HERE, "model.joblib")
METRICS_PATH = os.path.join(HERE, "metrics.json")

# Ensure env is loaded when run as a standalone CLI (the app already loads it).
if "SUPABASE_URL" not in os.environ:
    from dotenv import load_dotenv

    load_dotenv(os.path.join(os.path.dirname(HERE), ".env"))

# Enough real labels to skip synthetic augmentation entirely.
MIN_REAL_PER_CLASS = 40
TARGET_TOTAL = 400  # top up to this many rows with synthetic data


def load_real_dataset():
    """Pull labeled (terminal-stage) candidates and build (X, y)."""
    sb = get_client()
    # Map job_id -> embedding so we can compute the JD-match feature.
    jobs = sb.table("jobs").select("id, embedding").execute().data
    job_emb = {j["id"]: j.get("embedding") for j in jobs}

    rows = (
        sb.table("candidates")
        .select("id, job_id, ai_score, cv_url, cover_note, stage, embedding")
        .in_("stage", ["offer", "rejected"])
        .execute()
        .data
    )

    X, y = [], []
    for c in rows:
        label = label_for(c["stage"])
        if label is None:
            continue
        X.append(candidate_features(c, job_emb.get(c["job_id"])))
        y.append(label)
    return np.array(X, dtype=float), np.array(y, dtype=int)


def make_synthetic(n: int, seed: int = 0):
    """Synthetic rows from a known latent logistic model — gives a learnable
    signal so the pipeline is runnable before real labels exist.
    Columns must match ml.features.FEATURE_NAMES order."""
    rng = np.random.default_rng(seed)
    ai = rng.normal(60, 18, n).clip(0, 100)
    match = (0.7 * ai + 0.3 * rng.normal(60, 18, n)).clip(0, 100)  # correlated w/ ai
    has_cv = rng.binomial(1, 0.9, n).astype(float)
    note_len = rng.gamma(2.0, 120, n)
    years = rng.gamma(2.0, 2.5, n).clip(0, 25)
    seniority = (years / 3 + rng.normal(0, 1, n)).clip(0, 9).round()  # correlated w/ years
    skill_count = rng.poisson(6, n).astype(float)
    z = (
        -8.0
        + 0.05 * ai
        + 0.035 * match
        + 0.8 * has_cv
        + 0.0007 * note_len
        + 0.12 * years
        + 0.15 * seniority
        + 0.05 * skill_count
    )
    p = 1.0 / (1.0 + np.exp(-z))
    y = rng.binomial(1, p)
    X = np.column_stack([ai, match, has_cv, note_len, years, seniority, skill_count]).astype(float)
    return X, y.astype(int)


def main():
    X_real, y_real = load_real_dataset()
    n_real = len(y_real)
    pos_real = int(y_real.sum()) if n_real else 0
    neg_real = n_real - pos_real

    enough_real = pos_real >= MIN_REAL_PER_CLASS and neg_real >= MIN_REAL_PER_CLASS

    if enough_real:
        X, y = X_real, y_real
        n_syn = 0
    else:
        n_syn = max(TARGET_TOTAL - n_real, TARGET_TOTAL)
        X_syn, y_syn = make_synthetic(n_syn)
        if n_real:
            X = np.vstack([X_real, X_syn])
            y = np.concatenate([y_real, y_syn])
        else:
            X, y = X_syn, y_syn

    pipe = Pipeline(
        [
            ("impute", SimpleImputer(strategy="median")),
            ("scale", StandardScaler()),
            ("clf", LogisticRegression(max_iter=1000, class_weight="balanced")),
        ]
    )

    # Hold-out evaluation
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.25, random_state=0, stratify=y)
    pipe.fit(Xtr, ytr)
    proba = pipe.predict_proba(Xte)[:, 1]
    auc = float(roc_auc_score(yte, proba))
    acc = float(accuracy_score(yte, pipe.predict(Xte)))

    # Refit on everything for the shipped model
    pipe.fit(X, y)
    coefs = dict(zip(FEATURE_NAMES, [round(float(c), 4) for c in pipe.named_steps["clf"].coef_[0]]))

    meta = {
        "target": "P(offer) — offer=1, rejected=0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "features": FEATURE_NAMES,
        "n_total": int(len(y)),
        "n_real": int(n_real),
        "n_synthetic": int(n_syn),
        "positives": int(y.sum()),
        "using_synthetic": n_syn > 0,
        "roc_auc": round(auc, 4),
        "accuracy": round(acc, 4),
        "coefficients": coefs,
        "model": "LogisticRegression (balanced) + median-impute + standard-scale",
    }

    joblib.dump({"pipeline": pipe, "features": FEATURE_NAMES, "meta": meta}, MODEL_PATH)
    with open(METRICS_PATH, "w") as f:
        json.dump(meta, f, indent=2)

    print(json.dumps(meta, indent=2))
    print(f"\nSaved model -> {MODEL_PATH}")
    return meta


if __name__ == "__main__":
    main()
