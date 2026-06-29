"""
Minimal ICS (iCalendar) builder — no external deps.
Returns a UTF-8 string suitable for attaching as invite.ics.
"""

import uuid as _uuid
from datetime import datetime, timedelta, timezone
from typing import Optional


def _fmt(dt: datetime) -> str:
    return dt.strftime("%Y%m%dT%H%M%SZ")


def build_ics(
    summary: str,
    starts_at: datetime,
    duration_mins: int,
    description: str = "",
    uid: Optional[str] = None,
    organizer_email: str = "noreply@criterio.app",
    attendee_email: Optional[str] = None,
) -> str:
    uid = uid or str(_uuid.uuid4())
    ends_at = starts_at + timedelta(minutes=duration_mins)
    now = _fmt(datetime.now(timezone.utc))
    # ICS folds newlines into the literal sequence "\n"
    desc_escaped = description.replace("\n", "\\n")

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Criterio//Interview Scheduler//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:REQUEST",
        "BEGIN:VEVENT",
        f"UID:{uid}@criterio.app",
        f"DTSTAMP:{now}",
        f"DTSTART:{_fmt(starts_at)}",
        f"DTEND:{_fmt(ends_at)}",
        f"SUMMARY:{summary}",
        f"DESCRIPTION:{desc_escaped}",
        f"ORGANIZER:mailto:{organizer_email}",
    ]
    if attendee_email:
        lines.append(f"ATTENDEE;RSVP=TRUE:mailto:{attendee_email}")
    lines += ["END:VEVENT", "END:VCALENDAR"]
    return "\r\n".join(lines) + "\r\n"
