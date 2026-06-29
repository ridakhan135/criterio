"""
GDPR data retention.

Policy: candidate data is deleted RETENTION_MONTHS (default 12) after the final
decision (offer/rejected). We anchor on the candidate's last activity
(`last_contact`, falling back to `created_at`) as a proxy for the decision date.

Deleting a candidate row cascades to notes, pipeline_events, emails_sent,
ai_audit_log, and nps_responses (ON DELETE CASCADE). We also remove the CV file
from storage so no personal data lingers.
"""

import os
from datetime import datetime, timedelta, timezone

TERMINAL_STAGES = ["offer", "rejected"]


def _retention_days() -> int:
    months = int(os.getenv("RETENTION_MONTHS", "12"))
    return months * 30


def _parse(ts):
    if not ts:
        return None
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00"))
    except Exception:
        return None


def eligible(sb, older_than_days=None, company_id=None):
    """Candidates past the retention window. Scoped to a company if given."""
    days = older_than_days if older_than_days is not None else _retention_days()
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)

    job_ids = None
    if company_id:
        job_ids = [
            j["id"]
            for j in sb.table("jobs").select("id").eq("company_id", company_id).execute().data
        ]
        if not job_ids:
            return []

    q = (
        sb.table("candidates")
        .select("id, name, stage, created_at, last_contact, cv_url, job_id")
        .in_("stage", TERMINAL_STAGES)
    )
    if job_ids is not None:
        q = q.in_("job_id", job_ids)
    rows = q.execute().data

    out = []
    for r in rows:
        anchor = _parse(r.get("last_contact")) or _parse(r.get("created_at"))
        if anchor and anchor < cutoff:
            out.append(r)
    return out


def purge(sb, rows):
    """Delete the given candidate rows + their CV files. Returns count deleted."""
    deleted = 0
    for r in rows:
        cv_url = r.get("cv_url") or ""
        if "/cvs/" in cv_url:
            path = cv_url.split("/cvs/", 1)[1].split("?", 1)[0]
            try:
                sb.storage.from_("cvs").remove([path])
            except Exception:
                pass
        try:
            sb.table("candidates").delete().eq("id", r["id"]).execute()
            deleted += 1
        except Exception:
            pass
    return deleted
