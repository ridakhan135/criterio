# Criterio

An AI-native hiring platform for small and mid-size businesses. Criterio replaces spreadsheet-and-email hiring workflows with a single portal that screens CVs automatically, tracks candidates through a visual pipeline, and ensures no candidate is ever ghosted.

## What it does

- **Hiring managers** get AI-ranked shortlists, a Kanban pipeline, and one-click email drafting
- **Candidates** can track their own application status in real time and receive personalised feedback
- **Every AI ranking decision is logged and auditable** — bias flags surface before they compound

## Tech stack

| Layer | Technology |
|-------|-----------|
| Backend | FastAPI (Python) |
| Database | Supabase (Postgres + Auth + Storage) |
| Frontend | React + Vite + Tailwind CSS |
| AI | Claude API (CV scoring) |
| Email | Resend |
| Deployment | Railway (backend), Vercel (frontend) |

## Project structure

```
criterio/
├── backend/
│   ├── main.py              # FastAPI app entry point (registers all routers)
│   ├── scheduler.py         # APScheduler jobs (ghost sweep, nudges, GDPR purge)
│   ├── seed_demo.py         # Seed a demo company + candidates with PDF CVs
│   ├── pyproject.toml       # black / isort config
│   ├── routers/             # Route handlers (auth, jobs, candidates, apply,
│   │                        #   screen, emails, alerts, slots, nps, reports,
│   │                        #   match, ai, parse, ml, portal)
│   ├── services/            # supabase_client, auth_service, tenancy, mailer,
│   │                        #   cv_extractor, cv_parser, ai_scorer, email_writer,
│   │                        #   embeddings, retention, ics_builder, pdf_report
│   ├── ml/                  # Hire-likelihood model: features, train, predictor
│   ├── models/schemas.py    # Pydantic request/response models
│   ├── tests/               # pytest suite (critical paths)
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api.js           # Fetch wrapper (cookie auth, GET retry)
│   │   ├── auth.js          # Login/logout/session helpers
│   │   ├── components/      # Avatar, ScoreRing, Toast, ErrorBoundary, Icons…
│   │   └── pages/           # Login, Jobs, Pipeline, Fairness, Insights…
│   ├── .prettierrc
│   └── package.json
└── db/                      # SQL migrations — run in order in the Supabase editor
    ├── 001_create_tables.sql
    ├── 002_embeddings.sql
    ├── 003_note_feedback.sql
    └── 004_candidate_parsed.sql
```

## Getting started

### 1. Clone and install

```bash
git clone git@github.com:ridakhan135/criterio.git
cd criterio
```

### 2. Backend

```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # fill in your Supabase + API keys
uvicorn main:app --reload
```

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local  # set VITE_API_URL
npm run dev
```

### 4. Database

Open the Supabase SQL editor and run the `db/*.sql` migrations **in numeric order** (`001` → `004`). `001` creates all tables with RLS policies; the rest add embeddings, the note-feedback flag, and the cached CV parse. The backend degrades gracefully if a later migration hasn't been run yet.

## Environment variables

| Variable | Where to find it |
|----------|-----------------|
| `SUPABASE_URL` | Supabase project → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase project → Settings → API |
| `SUPABASE_JWT_SECRET` | Supabase project → Settings → API → JWT Secret |
| `RESEND_API_KEY` | resend.com → API Keys |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API Keys |

## Data retention (GDPR)

Candidate personal data is automatically deleted **12 months after the final
decision** (offer/rejected). A weekly job (`gdpr_purge` in `backend/scheduler.py`)
removes eligible candidate records and their CV files from storage; deletes cascade
to notes, pipeline events, emails, audit log, and NPS responses. The window is
configurable via the `RETENTION_MONTHS` env var. Admins can preview/run a purge
from the **AI fairness** page, or via `POST /api/gdpr/purge` (dry-run by default).

## Development phases

- **Phase 1 (weeks 1–2):** Foundation — auth, job management, candidate pipeline, Kanban UI
- **Phase 2 (weeks 3–4):** AI core — CV screening, scoring, bias audit trail
- **Phase 3 (weeks 5–6):** Communications — auto-emails, candidate NPS, feedback portal

## Licence

MIT — see [LICENSE](LICENSE).
