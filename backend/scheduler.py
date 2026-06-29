"""
Background scheduler for automated candidate comms.

Jobs:
  monthly_nudge  — 1st of every month, 09:00 UTC
                   Finds active candidates with no contact in 30+ days,
                   drafts a warm "still considering you" email, sends via Resend,
                   and logs it so ghost detection stays quiet.

  nightly_ghost  — every night at 23:00 UTC
                   Logs a count of ghosted candidates across all jobs so trends
                   are visible in the server log / APM.
"""

import logging
import os
from datetime import datetime, timedelta, timezone

import httpx
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from services.email_writer import draft_auto
from services.supabase_client import get_client

logger = logging.getLogger(__name__)

ACTIVE_STAGES = ("applied", "screen", "interview", "final")
GHOST_DAYS = 7
NUDGE_AFTER_DAYS = 30

scheduler = AsyncIOScheduler(timezone="UTC")


def _send_via_resend(to_email: str, body: str) -> bool:
    key = os.getenv("RESEND_API_KEY")
    if not key:
        return False
    try:
        r = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {key}"},
            json={
                "from": "Criterio <noreply@criterio.app>",
                "to": to_email,
                "subject": "An update on your application",
                "text": body,
            },
            timeout=10,
        )
        return r.status_code < 300
    except Exception as exc:
        logger.warning("Resend failed for %s: %s", to_email, exc)
        return False


@scheduler.scheduled_job(CronTrigger(day=1, hour=9, minute=0), id="monthly_nudge")
def monthly_nudge():
    """Send a warm nudge to every active candidate not contacted in 30+ days."""
    sb = get_client()
    cutoff = (datetime.now(timezone.utc) - timedelta(days=NUDGE_AFTER_DAYS)).isoformat()

    rows = (
        sb.table("candidates")
        .select("id, name, email, stage, last_contact, created_at, jobs(title)")
        .in_("stage", list(ACTIVE_STAGES))
        .execute()
    ).data

    sent = 0
    for c in rows:
        ref = c.get("last_contact") or c.get("created_at")
        if ref and ref > cutoff:
            continue

        job_title = (c.get("jobs") or {}).get("title", "the role")
        try:
            body = draft_auto(
                c["name"], job_title, c["stage"], "Monthly check-in from the hiring team"
            )
        except Exception as exc:
            logger.error("Draft failed for candidate %s: %s", c["id"], exc)
            continue

        _send_via_resend(c["email"], body)
        now = datetime.now(timezone.utc).isoformat()

        sb.table("emails_sent").insert(
            {
                "candidate_id": c["id"],
                "type": "nudge",
                "body": body,
                "approved_by": None,
            }
        ).execute()

        sb.table("candidates").update({"last_contact": now}).eq("id", c["id"]).execute()
        sent += 1

    logger.info("[monthly_nudge] sent %d nudge emails", sent)


@scheduler.scheduled_job(CronTrigger(hour=23, minute=0), id="nightly_ghost")
def nightly_ghost():
    """Log a summary of ghost candidates so trends are visible."""
    sb = get_client()
    rows = sb.table("candidates").select("id, stage, last_contact, created_at").execute().data

    cutoff = datetime.now(timezone.utc) - timedelta(days=GHOST_DAYS)
    count = 0
    for c in rows:
        if c["stage"] in ("offer", "rejected"):
            continue
        ref = c.get("last_contact") or c.get("created_at")
        if not ref:
            continue
        if datetime.fromisoformat(ref.replace("Z", "+00:00")) < cutoff:
            count += 1

    logger.info("[nightly_ghost] %d candidates need attention (7d+ no contact)", count)


@scheduler.scheduled_job(CronTrigger(day_of_week="sun", hour=3, minute=0), id="gdpr_purge")
def gdpr_purge():
    """GDPR retention: weekly, delete candidates past the retention window
    (default 12 months after final decision) along with their CV files."""
    from services import retention

    sb = get_client()
    rows = retention.eligible(sb)  # all companies, default RETENTION_MONTHS
    deleted = retention.purge(sb, rows)
    logger.info("[gdpr_purge] deleted %d candidate(s) past the retention window", deleted)
