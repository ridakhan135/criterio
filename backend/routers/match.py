"""
Semantic matching via embeddings (pgvector).
  POST /api/match/backfill          — embed jobs + candidates missing vectors
  GET  /api/match/job/{job_id}      — candidates ranked by CV<->JD similarity
  GET  /api/match/similar/{cand_id} — nearest candidates (find-similar + dedup)

All endpoints are scoped to the caller's company.
"""

import numpy as np
from fastapi import APIRouter, Depends, HTTPException

from routers.jobs import _company_id_for_user
from services import embeddings as emb
from services.auth_service import get_current_company
from services.cv_extractor import extract_text_from_cv
from services.cv_parser import parse_cv
from services.supabase_client import get_client

router = APIRouter()

DEDUP_THRESHOLD = 0.97  # cosine above this => almost certainly the same person


def _company_job_ids(sb, user) -> list:
    company_id = _company_id_for_user(user["user_id"])
    return [
        j["id"] for j in sb.table("jobs").select("id").eq("company_id", company_id).execute().data
    ]


def _job_text(job) -> str:
    return f"{job.get('title','')}\n\n{job.get('description','')}".strip()


def _candidate_text(c) -> str:
    """Prefer the CV text; fall back to name + cover note."""
    if c.get("cv_url"):
        try:
            txt = extract_text_from_cv(c["cv_url"])
            if txt:
                return txt
        except Exception:
            pass
    return f"{c.get('name','')}\n{c.get('cover_note') or ''}".strip()


@router.post("/backfill", summary="Generate embeddings for all jobs + candidates missing them")
def backfill(user=Depends(get_current_company)):
    sb = get_client()
    job_ids = _company_job_ids(sb, user)
    if not job_ids:
        return {"jobs_embedded": 0, "candidates_embedded": 0}

    jobs = (
        sb.table("jobs")
        .select("id, title, description, embedding")
        .in_("id", job_ids)
        .execute()
        .data
    )
    je = 0
    for j in jobs:
        if j.get("embedding"):
            continue
        vec = emb.embed_text(_job_text(j))
        if vec:
            sb.table("jobs").update({"embedding": emb.to_pgvector(vec)}).eq("id", j["id"]).execute()
            je += 1

    cands = (
        sb.table("candidates")
        .select("id, name, cover_note, cv_url, embedding")
        .in_("job_id", job_ids)
        .execute()
        .data
    )
    ce = 0
    for c in cands:
        if c.get("embedding"):
            continue
        vec = emb.embed_text(_candidate_text(c))
        if vec:
            sb.table("candidates").update({"embedding": emb.to_pgvector(vec)}).eq(
                "id", c["id"]
            ).execute()
            ce += 1

    return {"jobs_embedded": je, "candidates_embedded": ce}


@router.get("/job/{job_id}", summary="Semantic match % for each candidate vs the JD")
def match_for_job(job_id: str, user=Depends(get_current_company)):
    sb = get_client()
    if job_id not in _company_job_ids(sb, user):
        raise HTTPException(status_code=404, detail="Job not found")

    job = sb.table("jobs").select("embedding").eq("id", job_id).limit(1).execute().data
    if not job or not job[0].get("embedding"):
        raise HTTPException(status_code=409, detail="Job not embedded yet — run backfill")
    jd_vec = emb.from_pgvector(job[0]["embedding"])

    cands = sb.table("candidates").select("id, name, embedding").eq("job_id", job_id).execute().data
    results = []
    for c in cands:
        cv = emb.from_pgvector(c.get("embedding"))
        if not cv:
            results.append({"candidate_id": c["id"], "name": c["name"], "match_pct": None})
            continue
        sim = emb.cosine(jd_vec, cv)
        results.append(
            {
                "candidate_id": c["id"],
                "name": c["name"],
                "match_pct": emb.match_pct(sim),
                "similarity": round(sim, 4),
            }
        )
    results.sort(key=lambda r: (r["match_pct"] is not None, r["match_pct"] or 0), reverse=True)
    return results


@router.get("/similar/{candidate_id}", summary="Find similar candidates (+ duplicate detection)")
def similar(candidate_id: str, limit: int = 5, user=Depends(get_current_company)):
    sb = get_client()
    job_ids = _company_job_ids(sb, user)

    target = (
        sb.table("candidates")
        .select("id, job_id, embedding")
        .eq("id", candidate_id)
        .limit(1)
        .execute()
        .data
    )
    if not target or target[0]["job_id"] not in job_ids:
        raise HTTPException(status_code=404, detail="Candidate not found")
    tvec = emb.from_pgvector(target[0].get("embedding"))
    if not tvec:
        raise HTTPException(status_code=409, detail="Candidate not embedded yet — run backfill")

    pool = (
        sb.table("candidates")
        .select("id, name, email, job_id, embedding")
        .in_("job_id", job_ids)
        .execute()
        .data
    )
    scored = []
    for c in pool:
        if c["id"] == candidate_id:
            continue
        cv = emb.from_pgvector(c.get("embedding"))
        if not cv:
            continue
        sim = emb.cosine(tvec, cv)
        scored.append(
            {
                "candidate_id": c["id"],
                "name": c["name"],
                "email": c["email"],
                "job_id": c["job_id"],
                "similarity": round(sim, 4),
                "match_pct": emb.match_pct(sim),
                "likely_duplicate": sim >= DEDUP_THRESHOLD,
            }
        )
    scored.sort(key=lambda r: r["similarity"], reverse=True)
    return scored[:limit]


@router.get("/search/{job_id}", summary="Natural-language semantic search over a job's candidates")
def semantic_search(job_id: str, q: str, user=Depends(get_current_company)):
    sb = get_client()
    if job_id not in _company_job_ids(sb, user):
        raise HTTPException(status_code=404, detail="Job not found")
    qvec = emb.embed_text(q)
    if not qvec:
        return []
    cands = (
        sb.table("candidates")
        .select("id, name, stage, embedding")
        .eq("job_id", job_id)
        .execute()
        .data
    )
    results = []
    for c in cands:
        cv = emb.from_pgvector(c.get("embedding"))
        if not cv:
            continue
        sim = emb.cosine(qvec, cv)
        results.append(
            {
                "candidate_id": c["id"],
                "name": c["name"],
                "stage": c["stage"],
                "match_pct": emb.match_pct(sim),
                "similarity": round(sim, 4),
            }
        )
    results.sort(key=lambda r: r["similarity"], reverse=True)
    return results


@router.get("/clusters/{job_id}", summary="Cluster a job's candidates into archetypes")
def clusters(job_id: str, user=Depends(get_current_company)):
    sb = get_client()
    if job_id not in _company_job_ids(sb, user):
        raise HTTPException(status_code=404, detail="Job not found")
    cands = (
        sb.table("candidates")
        .select("id, name, cv_url, ai_score, embedding")
        .eq("job_id", job_id)
        .execute()
        .data
    )

    ids, vecs, nums, meta = [], [], [], []
    for c in cands:
        v = emb.from_pgvector(c.get("embedding"))
        if not v:
            continue
        try:
            p = parse_cv(c.get("cv_url"))
        except Exception:
            p = {"skills": [], "seniority": None, "years_experience": None}
        ids.append(c["id"])
        vecs.append(v)
        nums.append(
            [
                float(c["ai_score"]) if c.get("ai_score") is not None else np.nan,
                (
                    float(p.get("years_experience"))
                    if p.get("years_experience") is not None
                    else np.nan
                ),
                float(len(p.get("skills") or [])),
            ]
        )
        meta.append(
            {
                "ai_score": c.get("ai_score"),
                "skills": p.get("skills") or [],
                "seniority": p.get("seniority"),
            }
        )

    if len(vecs) < 2:
        return {"assignments": {}, "clusters": []}

    from sklearn.cluster import KMeans
    from sklearn.impute import SimpleImputer
    from sklearn.preprocessing import StandardScaler

    # Combine semantic text (embedding) with interpretable signals so archetypes
    # separate even when CV text is similar. Signals are up-weighted so they're
    # not drowned out by the 384-dim embedding.
    emb_std = StandardScaler().fit_transform(np.array(vecs))
    num_std = (
        StandardScaler().fit_transform(
            SimpleImputer(strategy="median").fit_transform(np.array(nums))
        )
        * 6.0
    )
    feat = np.hstack([emb_std, num_std])

    k = min(3, len(vecs))
    labels = KMeans(n_clusters=k, n_init=10, random_state=0).fit_predict(feat)

    # Global skill frequency, to surface each cluster's *distinctive* skills.
    global_freq = {}
    for m in meta:
        for s in m["skills"]:
            global_freq[s] = global_freq.get(s, 0) + 1
    n_total = len(meta)

    groups = {}
    for cid, lab, m in zip(ids, labels, meta):
        groups.setdefault(int(lab), []).append((cid, m))

    clusters_out, assignments = [], {}
    for lab, members in groups.items():
        scores, seniorities, freq = [], {}, {}
        for cid, m in members:
            assignments[cid] = lab
            if m["ai_score"] is not None:
                scores.append(m["ai_score"])
            if m["seniority"]:
                seniorities[m["seniority"]] = seniorities.get(m["seniority"], 0) + 1
            for s in m["skills"]:
                freq[s] = freq.get(s, 0) + 1
        sz = len(members)
        avg_score = round(sum(scores) / len(scores)) if scores else None
        top_sen = max(seniorities, key=seniorities.get) if seniorities else None
        # distinctive = over-represented in this cluster vs overall
        distinctive = sorted(
            freq.keys(),
            key=lambda s: (freq[s] / sz) - (global_freq.get(s, 0) / n_total),
            reverse=True,
        )
        distinctive = [s for s in distinctive if freq[s] / sz > global_freq.get(s, 0) / n_total][:2]
        skill_label = (
            ", ".join(distinctive)
            if distinctive
            else (", ".join([s for s, _ in sorted(freq.items(), key=lambda x: -x[1])[:2]]))
        )
        parts = [
            p
            for p in [
                top_sen,
                f"avg AI {avg_score}" if avg_score is not None else None,
                skill_label,
            ]
            if p
        ]
        label = " · ".join(parts) or f"Group {lab + 1}"
        clusters_out.append(
            {
                "index": lab,
                "size": sz,
                "label": label,
                "avg_score": avg_score,
                "members": [cid for cid, _ in members],
            }
        )
    clusters_out.sort(key=lambda c: -c["size"])
    return {"assignments": assignments, "clusters": clusters_out}
