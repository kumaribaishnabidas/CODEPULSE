from datetime import datetime, timezone

from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.github_integration import status
from app.models import GitHubConnection, User


def test_github_status_exposes_last_successful_sync_timestamp():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    try:
        with Session(engine) as db:
            user = User(
                id="github-status-user",
                email="github-status@example.com",
                full_name="GitHub Status Test",
                password_hash="not-used",
            )
            db.add(user)
            db.commit()

            assert status(user, db) == {
                "connected": False,
                "login": None,
                "connected_at": None,
                "last_synced_at": None,
                "last_attempted_at": None,
                "last_sync_error": None,
            }

            synced_at = datetime(2026, 12, 28, 12, 30, tzinfo=timezone.utc)
            db.add(
                GitHubConnection(
                    user_id=user.id,
                    github_user_id="123456",
                    github_login="codepulse-test",
                    encrypted_access_token="encrypted-placeholder",
                    last_synced_at=synced_at,
                    last_attempted_at=synced_at,
                    last_sync_error="Temporary diagnostic",
                )
            )
            db.commit()

            result = status(user, db)
            assert result["connected"] is True
            assert result["login"] == "codepulse-test"
            assert result["last_synced_at"].replace(tzinfo=timezone.utc) == synced_at
            assert result["last_attempted_at"].replace(tzinfo=timezone.utc) == synced_at
            assert result["last_sync_error"] == "Temporary diagnostic"
    finally:
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
