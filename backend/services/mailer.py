"""
Centralized outbound email (Resend).

One place for every email the app sends — confirmations, interview invites (ICS),
candidate OTP codes, nudges, NPS. Returns a truthful "sent" boolean so callers
never claim an email went out when it didn't.

Config (backend/.env):
  RESEND_API_KEY   — from https://resend.com/api-keys (required to actually send)
  EMAIL_FROM       — verified sender, e.g. "Criterio <noreply@yourdomain.com>".
                     Defaults to the Resend sandbox "onboarding@resend.dev", which
                     only delivers to your own Resend signup address.
"""

import base64
import logging
import os
from typing import Optional

import httpx

logger = logging.getLogger(__name__)

RESEND_URL = "https://api.resend.com/emails"
DEFAULT_FROM = "Criterio <onboarding@resend.dev>"


def from_address() -> str:
    return os.getenv("EMAIL_FROM", DEFAULT_FROM)


def is_configured() -> bool:
    return bool(os.getenv("RESEND_API_KEY"))


def send_email(
    to: str,
    subject: str,
    text: Optional[str] = None,
    html: Optional[str] = None,
    ics: Optional[str] = None,
    ics_filename: str = "invite.ics",
) -> bool:
    """Send one email. Returns True ONLY if the provider accepted it.
    With no RESEND_API_KEY (dev), logs the email and returns False — so the UI
    can tell the truth instead of claiming a send that didn't happen."""
    key = os.getenv("RESEND_API_KEY")
    if not key:
        logger.info("[mailer] no RESEND_API_KEY — not sent. to=%s subject=%r", to, subject)
        return False

    payload = {"from": from_address(), "to": to, "subject": subject}
    if text:
        payload["text"] = text
    if html:
        payload["html"] = html
    if not text and not html:
        payload["text"] = ""
    if ics:
        payload["attachments"] = [
            {
                "filename": ics_filename,
                "content": base64.b64encode(ics.encode()).decode(),
            }
        ]

    try:
        r = httpx.post(
            RESEND_URL, headers={"Authorization": f"Bearer {key}"}, json=payload, timeout=10
        )
        if r.status_code >= 300:
            logger.warning(
                "[mailer] Resend rejected (%s) to=%s: %s", r.status_code, to, r.text[:300]
            )
            return False
        return True
    except Exception as exc:
        logger.warning("[mailer] send error to=%s: %s", to, exc)
        return False
