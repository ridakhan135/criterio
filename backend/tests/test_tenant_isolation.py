"""
Multi-tenant isolation regression test.

The backend uses the Supabase service-role key (bypasses RLS), so tenant
isolation is enforced in code via services/tenancy.py guards. This test proves
Company B cannot read or mutate Company A's data.

Run against a live server:
    ./venv/bin/uvicorn main:app --port 8000 &
    ./venv/bin/python tests/test_tenant_isolation.py
Requires demo@criterio.app (Company A) to exist with at least one job + candidate.
"""

import os
import sys
import time

import httpx
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from services.supabase_client import get_client  # noqa: E402

BASE = os.getenv("TEST_BASE_URL", "http://localhost:8000")


def _login(email, password):
    return httpx.post(
        f"{BASE}/api/company/auth/login", json={"email": email, "password": password}
    ).json()["access_token"]


def main():
    sb = get_client()
    failures = []

    def chk(name, cond):
        print(("PASS " if cond else "FAIL ") + name)
        if not cond:
            failures.append(name)

    # Company A — existing demo workspace
    tokA = _login("demo@criterio.app", "CriterioDemo123!")
    HA = {"Authorization": f"Bearer {tokA}"}
    jobA = httpx.get(f"{BASE}/api/company/jobs", headers=HA).json()[0]["id"]
    candA = httpx.get(f"{BASE}/api/candidates/{jobA}", headers=HA).json()[0]["id"]

    # Company B — throwaway attacker
    ts = int(time.time())
    EB = f"isolation-test+{ts}@example.com"
    httpx.post(f"{BASE}/api/company/auth/signup", json={"email": EB, "password": "Test1234!"})
    tokB = _login(EB, "Test1234!")
    HB = {"Authorization": f"Bearer {tokB}"}
    jobB = httpx.post(
        f"{BASE}/api/company/jobs", json={"title": "B role", "description": "x"}, headers=HB
    ).json()["id"]

    try:
        # B must be blocked (404) from every A resource
        chk(
            "B cannot list A candidates",
            httpx.get(f"{BASE}/api/candidates/{jobA}", headers=HB).status_code == 404,
        )
        chk(
            "B cannot read A CV",
            httpx.get(f"{BASE}/api/candidate/{candA}/cv", headers=HB).status_code == 404,
        )
        chk(
            "B cannot move A stage",
            httpx.patch(
                f"{BASE}/api/candidates/{candA}/stage", json={"stage": "offer"}, headers=HB
            ).status_code
            == 404,
        )
        chk(
            "B cannot note A",
            httpx.post(
                f"{BASE}/api/candidates/{candA}/notes", json={"body": "x"}, headers=HB
            ).status_code
            == 404,
        )
        chk(
            "B cannot read A notes",
            httpx.get(f"{BASE}/api/candidates/{candA}/notes", headers=HB).status_code == 404,
        )
        chk(
            "B cannot override A score",
            httpx.patch(
                f"{BASE}/api/candidates/{candA}/score", json={"score": 1, "note": "x"}, headers=HB
            ).status_code
            == 404,
        )
        chk(
            "B cannot read A audit",
            httpx.get(f"{BASE}/api/audit/{jobA}", headers=HB).status_code == 404,
        )
        chk(
            "B cannot read A alerts",
            httpx.get(f"{BASE}/api/alerts/{jobA}", headers=HB).status_code == 404,
        )
        chk(
            "B cannot list A slots",
            httpx.get(f"{BASE}/api/slots/{jobA}/all", headers=HB).status_code == 404,
        )
        chk(
            "B cannot create slot on A job",
            httpx.post(
                f"{BASE}/api/slots",
                json={"job_id": jobA, "starts_at": "2026-09-01T10:00:00Z", "duration_mins": 30},
                headers=HB,
            ).status_code
            == 404,
        )
        chk(
            "B cannot get A fairness PDF",
            httpx.get(f"{BASE}/api/reports/{jobA}/fairness.pdf", headers=HB).status_code == 404,
        )
        chk(
            "B cannot draft email for A candidate",
            httpx.post(
                f"{BASE}/api/emails/draft", json={"candidate_id": candA, "mode": "auto"}, headers=HB
            ).status_code
            == 404,
        )
        # Owner still works
        chk(
            "A can list own candidates",
            httpx.get(f"{BASE}/api/candidates/{jobA}", headers=HA).status_code == 200,
        )
        # NPS scoped
        chk("B sees zero NPS", httpx.get(f"{BASE}/api/nps/score", headers=HB).json()["total"] == 0)
    finally:
        sb.table("jobs").delete().eq("id", jobB).execute()
        for u in sb.auth.admin.list_users():
            if getattr(u, "email", "") == EB:
                sb.auth.admin.delete_user(u.id)

    print(
        f"\n{'ALL PASSED' if not failures else f'{len(failures)} FAILED: ' + ', '.join(failures)}"
    )
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
