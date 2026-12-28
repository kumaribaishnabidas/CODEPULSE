from datetime import timezone

import httpx
import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.insights import repository_insights
from app.models import GitHubConnection, Repository, RepositorySnapshot, User


def test_failed_github_refresh_does_not_persist_a_snapshot(monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            user = User(
                email="refresh-failure@example.com",
                full_name="Refresh Failure Tester",
                password_hash="not-a-real-password-hash",
            )
            db.add(user)
            db.flush()
            repository = Repository(
                user_id=user.id,
                github_repo_id="456",
                name="unavailable",
                full_name="owner/unavailable",
                html_url="https://github.com/owner/unavailable",
                default_branch="main",
            )
            db.add(repository)
            db.commit()

            def github_failure(request):
                return httpx.Response(502, request=request)

            client = httpx.Client(transport=httpx.MockTransport(github_failure))
            monkeypatch.setattr("app.insights.httpx.Client", lambda timeout: client)
            monkeypatch.setattr("app.insights.repository_access_token", lambda connection, repo: "test-token")

            with pytest.raises(HTTPException) as error:
                repository_insights(repository.id, user=user, db=db)

            assert error.value.status_code == 502
            saved = db.scalars(
                select(RepositorySnapshot).where(
                    RepositorySnapshot.repository_id == repository.id,
                    RepositorySnapshot.user_id == user.id,
                )
            ).all()
            assert saved == []
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()
