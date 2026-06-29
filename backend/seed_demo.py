"""
Seed demo data for local testing.

Creates a demo company (tied to demo@criterio.app), a handful of jobs, and
realistic applicants for each — including a real PDF CV uploaded to the `cvs`
storage bucket so "View resume" works in the pipeline.

Run from the backend/ directory:
    ./venv/bin/python seed_demo.py

Idempotent: it deletes the demo company's existing jobs (and their candidates,
via cascade) before re-seeding.
"""

import os
import random
import textwrap
import uuid
from datetime import datetime, timedelta, timezone
from io import BytesIO

from dotenv import dotenv_values
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from supabase import create_client

HERE = os.path.dirname(os.path.abspath(__file__))
env = dotenv_values(os.path.join(HERE, ".env"))
sb = create_client(env["SUPABASE_URL"], env["SUPABASE_SERVICE_ROLE_KEY"])

DEMO_EMAIL = "demo@criterio.app"
DEMO_PASSWORD = "CriterioDemo123!"

random.seed(42)


# ── helpers ────────────────────────────────────────────────────────────────
def iso(days_ago):
    return (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()


def resolve_demo_user_id():
    """Find the demo auth user, creating it (confirmed) if missing."""
    try:
        users = sb.auth.admin.list_users()
        for u in users:
            if getattr(u, "email", None) == DEMO_EMAIL:
                return u.id
    except Exception as e:
        print("  list_users failed, will try create:", e)
    created = sb.auth.admin.create_user(
        {
            "email": DEMO_EMAIL,
            "password": DEMO_PASSWORD,
            "email_confirm": True,
        }
    )
    return created.user.id


def ensure_company(user_id):
    row = sb.table("companies").select("id").eq("user_id", user_id).limit(1).execute()
    if row.data:
        cid = row.data[0]["id"]
        sb.table("companies").update({"name": "Criterio (Demo)"}).eq("id", cid).execute()
        return cid
    created = (
        sb.table("companies").insert({"user_id": user_id, "name": "Criterio (Demo)"}).execute()
    )
    return created.data[0]["id"]


def make_cv_pdf(name, role, summary, skills, experience):
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    width, height = letter
    x, y = 72, height - 72

    c.setFont("Helvetica-Bold", 22)
    c.drawString(x, y, name)
    y -= 26
    c.setFont("Helvetica", 12)
    c.setFillColorRGB(0.15, 0.39, 0.92)
    c.drawString(x, y, role)
    c.setFillColorRGB(0, 0, 0)
    y -= 32

    def heading(t):
        nonlocal y
        c.setFont("Helvetica-Bold", 13)
        c.drawString(x, y, t)
        y -= 18

    def body(t):
        nonlocal y
        c.setFont("Helvetica", 10.5)
        for line in textwrap.wrap(t, 92):
            c.drawString(x, y, line)
            y -= 14
        y -= 6

    heading("Summary")
    body(summary)
    heading("Experience")
    for e in experience:
        c.setFont("Helvetica-Bold", 10.5)
        c.drawString(x, y, e["title"])
        y -= 14
        body(e["detail"])
    heading("Skills")
    body(", ".join(skills))

    c.showPage()
    c.save()
    return buf.getvalue()


def upload_cv(job_id, pdf_bytes):
    path = f"{job_id}/{uuid.uuid4()}.pdf"
    sb.storage.from_("cvs").upload(path, pdf_bytes, {"content-type": "application/pdf"})
    return sb.storage.from_("cvs").get_public_url(path)


# ── fake content ───────────────────────────────────────────────────────────
JOBS = [
    {
        "title": "Senior Full-Stack Engineer (React + FastAPI)",
        "description": (
            "About Criterio\n"
            "Criterio is an AI-native hiring platform that replaces spreadsheet-and-email "
            "recruiting with a single workspace.\n\n"
            "The role\n"
            "Own features end-to-end across our FastAPI backend and React + Vite frontend. "
            "Work directly with the founders and ship to production weekly.\n\n"
            "Requirements\n"
            "• 5+ years building production web apps\n"
            "• Strong Python (FastAPI) and modern React\n"
            "• Comfortable designing Postgres schemas\n\n"
            "Logistics: Full-time · Remote (UK/EU) · Competitive salary + equity"
        ),
        "role": "Senior Full-Stack Engineer",
    },
    {
        "title": "Product Designer",
        "description": (
            "We're hiring a Product Designer to own the end-to-end experience of our hiring "
            "workspace — from candidate application to the recruiter pipeline.\n\n"
            "You will\n"
            "• Run discovery, wireframe, and ship polished UI in Figma\n"
            "• Partner closely with engineering on a shared design system\n"
            "• Obsess over clarity, accessibility, and warmth\n\n"
            "Requirements: 4+ years in product design, strong portfolio, systems thinking.\n"
            "Logistics: Full-time · Hybrid (London) "
        ),
        "role": "Product Designer",
    },
    {
        "title": "Founding Account Executive",
        "description": (
            "As our Founding AE you'll own the full sales cycle selling Criterio to SMB "
            "hiring teams — from first demo to close.\n\n"
            "You will\n"
            "• Build and run outbound pipeline\n"
            "• Run discovery calls and product demos\n"
            "• Shape our sales playbook from scratch\n\n"
            "Requirements: 3+ years B2B SaaS closing experience, startup hustle.\n"
            "Logistics: Full-time · Remote (US) · Base + uncapped commission"
        ),
        "role": "Account Executive",
    },
]

FIRST = [
    "Ada",
    "Marcus",
    "Priya",
    "Diego",
    "Grace",
    "Liam",
    "Sofia",
    "Noah",
    "Mei",
    "Omar",
    "Hannah",
    "Ethan",
    "Zara",
    "Lucas",
    "Aisha",
    "Tom",
    "Nina",
    "Carlos",
]
LAST = [
    "Lovelace",
    "Chen",
    "Patel",
    "Rivera",
    "Hopper",
    "Murphy",
    "Garcia",
    "Kim",
    "Tanaka",
    "Hassan",
    "Okafor",
    "Schmidt",
    "Ali",
    "Novak",
    "Bauer",
    "Singh",
]

STAGE_PLAN = [
    "applied",
    "applied",
    "applied",
    "screen",
    "screen",
    "interview",
    "final",
    "offer",
    "rejected",
]

SKILLS = {
    "Senior Full-Stack Engineer": [
        "Python",
        "FastAPI",
        "React",
        "TypeScript",
        "PostgreSQL",
        "Docker",
        "AWS",
    ],
    "Product Designer": [
        "Figma",
        "Design Systems",
        "Prototyping",
        "User Research",
        "Accessibility",
        "HTML/CSS",
    ],
    "Account Executive": [
        "Outbound",
        "Discovery",
        "Demos",
        "Salesforce",
        "Negotiation",
        "Forecasting",
    ],
}


def cover_note(name, role):
    return (
        f"Hi — I'm excited about the {role} role at Criterio. I've spent the last few "
        f"years doing exactly this kind of work and I love your mission of never ghosting "
        f"a candidate. Would love to chat. — {name.split()[0]}"
    )


def experience_for(role):
    return [
        {
            "title": f"Senior {role} — Acme Corp (2021–present)",
            "detail": "Led key initiatives, shipped customer-facing features, and mentored juniors.",
        },
        {
            "title": f"{role} — Globex (2018–2021)",
            "detail": "Owned a core product area end-to-end and improved key metrics quarter over quarter.",
        },
    ]


# ── run ────────────────────────────────────────────────────────────────────
def main():
    print("Resolving demo user…")
    user_id = resolve_demo_user_id()
    print("  user_id:", user_id)

    company_id = ensure_company(user_id)
    print("  company_id:", company_id)

    print("Clearing existing demo jobs…")
    existing = sb.table("jobs").select("id").eq("company_id", company_id).execute()
    for j in existing.data:
        sb.table("jobs").delete().eq("id", j["id"]).execute()
    print(f"  removed {len(existing.data)} job(s)")

    total_candidates = 0
    for spec in JOBS:
        job = (
            sb.table("jobs")
            .insert(
                {
                    "company_id": company_id,
                    "title": spec["title"],
                    "description": spec["description"],
                    "status": "open",
                }
            )
            .execute()
            .data[0]
        )
        job_id = job["id"]
        role = spec["role"]
        print(f"\nJob: {spec['title']}  ({job_id})")

        n = random.randint(5, 7)
        used = set()
        for i in range(n):
            while True:
                name = f"{random.choice(FIRST)} {random.choice(LAST)}"
                if name not in used:
                    used.add(name)
                    break
            email = name.lower().replace(" ", ".") + "@example.com"
            stage = STAGE_PLAN[i % len(STAGE_PLAN)]
            score = random.randint(34, 95)
            created_days = random.randint(2, 28)
            # Some candidates haven't been contacted in 8+ days -> ghost alerts
            last_contact_days = random.choice([1, 2, 3, 9, 12, 14])
            summary = (
                f"{role} with {random.randint(4, 9)} years of experience shipping "
                f"high-quality work. Known for ownership, clear communication, and care "
                f"for the end user."
            )
            pdf = make_cv_pdf(name, role, summary, SKILLS[role], experience_for(role))
            cv_url = upload_cv(job_id, pdf)

            sb.table("candidates").insert(
                {
                    "job_id": job_id,
                    "name": name,
                    "email": email,
                    "cv_url": cv_url,
                    "cover_note": cover_note(name, role),
                    "ai_score": score,
                    "stage": stage,
                    "created_at": iso(created_days),
                    "last_contact": iso(last_contact_days),
                }
            ).execute()
            total_candidates += 1
            print(f"  + {name:22} {stage:10} score={score}")

    print(f"\nDone. {len(JOBS)} jobs, {total_candidates} candidates.")
    print(f"Log in at http://localhost:5173/login  ·  {DEMO_EMAIL} / {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()
