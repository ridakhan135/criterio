from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import auth, jobs, candidates, apply

app = FastAPI(title="Criterio API", version="1.0.0")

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


@app.get("/health")
def health():
    return {"status": "ok"}
