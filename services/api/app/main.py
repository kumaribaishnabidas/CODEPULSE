from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from . import models  # noqa: F401
from .activity import router as activity_router
from .auth import router as auth_router
from .code_quality import router as code_quality_router
from .contributions import router as contributions_router
from .work_queue import router as work_queue_router
from .config import settings
from .database import engine
from .github_integration import router as github_router
from .insights import router as insights_router
from .security_headers import apply_security_headers

app = FastAPI(
    title="CODEPULSE API",
    version="0.1.0",
    description="Developer Intelligence Platform API",
)
@app.middleware("http")
async def add_browser_security_headers(request, call_next):
    response = await call_next(request)
    return apply_security_headers(response)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(auth_router)
app.include_router(github_router)
app.include_router(insights_router)
app.include_router(code_quality_router)
app.include_router(contributions_router)
app.include_router(activity_router)
app.include_router(work_queue_router)


@app.get("/health", tags=["operations"])
def health():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception:
        return {"status": "degraded", "database": "unavailable"}
