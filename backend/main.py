from dotenv import load_dotenv
load_dotenv()

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import auth, jobs, candidates, apply, screen, emails, alerts, slots, nps, reports, match, ai, portal, ml, parse
from scheduler import scheduler


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler.start()
    yield
    scheduler.shutdown(wait=False)


app = FastAPI(title="Criterio API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",   # Vite dev server
        "http://localhost:3000",
    ],
    allow_credentials=True,        # required so the httpOnly cookie is sent cross-origin
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router,       prefix="/api/company",  tags=["auth"])
app.include_router(jobs.router,       prefix="/api/company",  tags=["jobs"])
app.include_router(candidates.router, prefix="/api",          tags=["candidates"])
app.include_router(apply.router,      prefix="/api/apply",    tags=["apply"])
app.include_router(screen.router,     prefix="/api/screen",   tags=["screen"])
app.include_router(emails.router,     prefix="/api/emails",   tags=["emails"])
app.include_router(alerts.router,     prefix="/api/alerts",   tags=["alerts"])
app.include_router(slots.router,      prefix="/api/slots",    tags=["slots"])
app.include_router(nps.router,        prefix="/api/nps",      tags=["nps"])
app.include_router(reports.router,    prefix="/api/reports",  tags=["reports"])
app.include_router(match.router,      prefix="/api/match",    tags=["match"])
app.include_router(ai.router,         prefix="/api/ai",       tags=["ai"])
app.include_router(portal.router,     prefix="/api/portal",   tags=["portal"])
app.include_router(ml.router,         prefix="/api/ml",       tags=["ml"])
app.include_router(parse.router,      prefix="/api/parse",    tags=["parse"])


@app.get("/health")
def health():
    return {"status": "ok"}
