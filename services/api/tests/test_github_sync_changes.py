from datetime import datetime, timezone

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.github_integration import apply_repository_sync
from app.models import GitHubConnection, Repository, User


def setup_database():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    return engine


def setup_records(db):
    user = User(
        id="sync-change-user",
        email="sync-change@example.com",
        full_name="Sync Change Test",
        password_hash="not-used",
    )
    connection = GitHubConnection(
        user_id=user.id,
        github_user_id="123",
        github_login="sync-test",
        encrypted_access_token="encrypted-placeholder",
    )
    db.add_all([user, connection])
    db.commit()
    return user, connection


def repository(**overrides):
    item = {
        "id": 42,
        "name": "demo",
        "full_name": "owner/demo",
        "description": "A demo repository",
        "html_url": "https://github.com/owner/demo",
        "default_branch": "main",
        "private": False,
        "stargazers_count": 3,
        "forks_count": 1,
        "language": "Python",
    }
    item.update(overrides)
    return item


def test_sync_reports_created_unchanged_and_updated_without_touching_unchanged_rows():
    engine = setup_database()
    try:
        with Session(engine) as db:
            user, connection = setup_records(db)

            first = apply_repository_sync(db, user, connection, [repository()])
            assert first == {"synced": 1, "created": 1, "updated": 0, "unchanged": 0}

            row = db.scalar(
                select(Repository).where(
                    Repository.user_id == user.id,
                    Repository.github_repo_id == "42",
                )
            )
            original_updated_at = row.updated_at

            second = apply_repository_sync(db, user, connection, [repository()])
            assert second == {"synced": 1, "created": 0, "updated": 0, "unchanged": 1}
            assert row.updated_at == original_updated_at

            third = apply_repository_sync(
                db, user, connection, [repository(stargazers_count=8)]
            )
            assert third == {"synced": 1, "created": 0, "updated": 1, "unchanged": 0}
            assert row.stars == 8
            assert row.updated_at >= original_updated_at
            assert connection.last_synced_at is not None
    finally:
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
