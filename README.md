# Criterio

**An AI-native hiring platform that never ghosts a candidate.**

Criterio replaces the spreadsheet-and-email hiring workflow with a single workspace: it screens CVs with AI, ranks and matches candidates, tracks them through a visual pipeline, drafts warm personalised emails, and makes sure no applicant ever falls through the cracks — while keeping every AI decision logged and auditable.

---

## Why it exists

Small and mid-size teams hire out of inboxes and spreadsheets. The result is slow screening, inconsistent decisions, and — worst of all — **candidates who never hear back**. That "ghosting" quietly destroys employer brand and wastes the goodwill of people who took time to apply.

Criterio is built around one promise: **every candidate gets a timely, human response.** AI does the heavy lifting (reading CVs, ranking, drafting) so a small team can give every applicant a fair look and a real reply — and a built-in audit trail keeps the AI honest.

## Who it's for

- **Hiring managers** — AI-ranked shortlists, a Kanban pipeline, semantic candidate search, one-click email drafting, and "needs attention" alerts.
- **Candidates** — a public application form, a status portal, timely updates, and a post-process feedback survey.
- **Company admins** — an AI fairness & audit dashboard plus GDPR data-retention controls.

---

## Features

### Pipeline & workflow
- **Kanban pipeline** — drag-and-drop across Applied → Phone Screen → Interview → Final → Offer / Rejected, with an audited stage history.
- **Jobs** — create, view, edit, open/close; each job gets a public `/apply/:id` link.
- **Search & filters** — by name/email, AI score, skill, years of experience, "needs attention," plus sort options.
- **Candidate compare** — pick 2–3 candidates for an AI side-by-side verdict.
- **Ghost prevention** — candidates with no contact in 7+ days surface as alerts (one-click email / snooze); a nightly job logs the trend.

### AI screening & communication
- **CV scoring** — every CV is scored 0–100 against the JD with reasoning + gaps, written to an append-only audit log.
- **Manual override** — a recruiter can override any AI score with a required reason (also logged) — human-in-the-loop by design.
- **CV summary** — one-click AI summary of a CV vs the job (strengths / gaps).
- **Email drafting** — auto or "rewrite my note" mode, with a type (update / rejection / nudge / confirmation) that drives tone and subject. Drafts are **never auto-sent** — the manager approves first. Full sent-email timeline per candidate.
- **Notes vs feedback** — recruiter-only notes stay private; entries marked **feedback** are the only ones the AI uses when drafting.

### Machine learning & matching
- **Semantic matching** — local sentence-transformer embeddings (pgvector) power CV↔JD **match %**, **find-similar** (talent pool across jobs), and **duplicate detection**.
- **Semantic search** — a natural-language box ("React dev with fintech experience") ranks candidates by meaning.
- **CV parsing** — structured skills / years / seniority extraction, surfaced as chips and as **skills-gap** (matched vs missing vs the JD); cached so PDFs aren't re-parsed on every load.
- **Archetype clustering** — KMeans groups a job's applicants into personas for fast triage.
- **Hire-likelihood model** — a supervised model (scikit-learn) predicting P(offer) from score, match, experience, and skills. Trains on real outcomes, with synthetic cold-start so it runs day one.

### Fairness, compliance & comms
- **AI fairness & audit dashboard** — score distribution, outcome rates by band, an adverse-impact (four-fifths) check, a bias alert for cohorts scoring well below average, and the AI reasoning log.
- **GDPR data retention** — candidate data (and CV files) auto-deleted 12 months after the final decision; previewable/runnable from the dashboard.
- **Interview scheduling** — manager slots + a public, no-login slot picker with `.ics` confirmations.
- **Candidate NPS** — a post-decision survey + employer-brand score.

### UX & reliability
- Avatars, circular score gauges, toasts, skeleton loading, and tasteful motion (respects `prefers-reduced-motion`).
- App-wide error boundary, request retries on transient failures, and tenant-isolation guards on every company route.

---

## Tech stack

| Layer | Technology |
|-------|-----------|
| Backend | FastAPI (Python 3.9) |
| Database | Supabase (Postgres + Auth + Storage + pgvector) |
| Frontend | React + Vite + Tailwind CSS |
| LLM | Groq (`llama-3.3-70b`) — CV scoring, summaries, email drafting |
| ML | fastembed (embeddings) · scikit-learn (hire-likelihood) |
| Email | Resend |
| Scheduling | APScheduler (ghost sweep, nudges, NPS, GDPR purge) |
| Deployment | Railway (backend), Vercel (frontend) |

## Project structure

```
criterio/
├── backend/
│   ├── main.py              # FastAPI app entry point (registers all routers)
│   ├── scheduler.py         # APScheduler jobs (ghost sweep, nudges, GDPR purge)
│   ├── seed_demo.py         # Seed a demo company + candidates with PDF CVs
│   ├── routers/             # auth, jobs, candidates, apply, screen, emails,
│   │                        #   alerts, slots, nps, reports, match, ai, parse, ml, portal
│   ├── services/            # supabase_client, auth_service, tenancy, mailer,
│   │                        #   cv_extractor, cv_parser, ai_scorer, email_writer,
│   │                        #   embeddings, retention, ics_builder, pdf_report
│   ├── ml/                  # Hire-likelihood model: features, train, predictor
│   ├── models/schemas.py    # Pydantic request/response models
│   └── tests/               # pytest suite (critical paths)
├── frontend/
│   └── src/
│       ├── api.js · auth.js # fetch wrapper (cookie auth, GET retry) + session
│       ├── components/      # Avatar, ScoreRing, Toast, ErrorBoundary, Icons…
│       └── pages/           # Login, Jobs, Pipeline, Fairness, Insights…
└── db/                      # SQL migrations — run in order in the Supabase editor
    ├── 001_create_tables.sql · 002_embeddings.sql
    └── 003_note_feedback.sql · 004_candidate_parsed.sql
```

---

## Getting started

### 1. Clone

```bash
git clone git@github.com:ridakhan135/criterio.git
cd criterio
```

### 2. Database

In the Supabase SQL editor, run the migrations in `db/` **in numeric order** (`001` → `004`). `001` creates all tables with row-level-security; the rest add pgvector embeddings, the note-feedback flag, and the cached CV parse. (The backend degrades gracefully if a later migration hasn't run yet.)

### 3. Backend

```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # fill in Supabase + Groq (+ optional Resend)
uvicorn main:app --reload   # http://localhost:8000  (docs at /docs)
```

### 4. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

No frontend env is needed for local dev — Vite proxies `/api` to `http://localhost:8000`. (Set `VITE_API_URL` only for a non-default backend URL.)

### 5. Seed demo data (optional)

```bash
cd backend && ./venv/bin/python seed_demo.py
```

Creates a demo company, three jobs, and ~18 applicants with real PDF CVs. Log in with **`demo@criterio.app` / `CriterioDemo123!`**.

## Environment variables

| Variable | Required | Where to find it |
|----------|----------|-----------------|
| `SUPABASE_URL` | ✅ | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | Supabase → Settings → API |
| `SUPABASE_ANON_KEY` | ✅ | Supabase → Settings → API |
| `SUPABASE_JWT_SECRET` | ✅ | Supabase → Settings → API → JWT Secret |
| `GROQ_API_KEY` | ✅ | console.groq.com → API Keys |
| `GROQ_MODEL` | – | defaults to `llama-3.3-70b-versatile` |
| `RESEND_API_KEY` | – | resend.com → API Keys (sends are no-ops without it) |
| `FRONTEND_URL` | – | used in candidate email links |
| `RETENTION_MONTHS` | – | GDPR auto-delete window (default 12) |

---

## How to use it

1. **Post a job** — *Jobs → New job* (title + description). Copy the public **apply link** from the job's detail modal.
2. **Collect applications** — candidates apply at `/apply/:jobId` (name, email, PDF CV, optional cover note). Each gets a confirmation email and is embedded + parsed automatically.
3. **Screen with AI** — open a job's **Pipeline**, run **AI shortlist** to score everyone, then sort by AI score, blended match, or hire-likelihood.
4. **Dig in** — click a candidate for the drawer: AI score (with override), hire-likelihood, JD-match, parsed skills + gap, AI CV summary, resume, notes/feedback, and email history.
5. **Communicate** — draft an email (auto or guided), pick the type, approve, and send. Moving a stage or sending an email resets the candidate's ghost timer.
6. **Search & compare** — use smart (semantic) search, the archetype chips, or select 2–3 candidates to AI-compare.
7. **Govern** — open **AI fairness** for score distributions, the adverse-impact check, bias alerts, and the GDPR retention controls.

---

## AI & ML — how it works (and honest limits)

- **LLM (Groq)** does CV scoring, summaries, and email drafting via prompts. Scoring is instructed to ignore protected characteristics and to return reasoning + gaps, which are logged.
- **Embeddings** (local, `fastembed` / BGE) power matching, search, find-similar, and dedup via pgvector cosine similarity.
- **Hire-likelihood model** (`backend/ml/`) is a logistic-regression pipeline trained on terminal outcomes (offer/rejected). Retrain with `python -m ml.train` or `POST /api/ml/train`.

**Caveats, stated plainly:**
- Until real offer/rejected outcomes accumulate, the hire-likelihood model trains mostly on **synthetic data** (flagged via `using_synthetic` in its metrics) — treat it as experimental until then.
- Criterio intentionally **does not collect protected characteristics**, so the fairness dashboard monitors score distribution and outcome rates **across score bands**, not demographic groups.

## Data retention (GDPR)

Candidate personal data and CV files are auto-deleted **12 months after the final decision** by a weekly job (`gdpr_purge`), cascading to notes, events, emails, audit log, and NPS. Configurable via `RETENTION_MONTHS`; preview/run from the AI fairness page or `POST /api/gdpr/purge` (dry-run by default).

## Development

```bash
# Dev tooling (pytest, black, isort)
cd backend && pip install -r requirements-dev.txt

# Format
./venv/bin/isort . && ./venv/bin/black .          # backend
cd ../frontend && npx prettier --write "src/**/*.{js,jsx,css}"   # frontend

# Multi-tenant isolation test — run against a live server with demo data seeded
cd ../backend && ./venv/bin/uvicorn main:app --port 8000 &
./venv/bin/python tests/test_tenant_isolation.py
```

The tenant-isolation test proves one company cannot read or mutate another's data (isolation is enforced in code via `services/tenancy.py`, since the service-role key bypasses RLS). `pytest` is configured for adding unit tests as the suite grows. API docs are auto-generated at `http://localhost:8000/docs`.

## Roadmap

Not yet built (intentionally out of scope or pending data): native mobile apps, calendar (Google/Outlook) sync, interview transcription, multi-user roles/permissions, job-board syndication, password reset, bulk actions, and outcome-trained ghosting-risk / calibration models.

## Licence

MIT — see [LICENSE](LICENSE).
