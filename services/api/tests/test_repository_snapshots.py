from datetime import datetime, timezone

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Repository, RepositorySnapshot, User


def test_repository_snapshots_persist_metrics_and_weekly_activity():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            user = User(
                email="snapshot@example.com",
                full_name="Snapshot Tester",
                password_hash="not-a-real-password-hash",
            )
            db.add(user)
            db.flush()
            repository = Repository(
                user_id=user.id,
                github_repo_id="123",
                name="sample",
                full_name="owner/sample",
                html_url="https://github.com/owner/sample",
                default_branch="main",
            )
            db.add(repository)
            db.flush()
            captured_at = datetime(2026, 12, 28, tzinfo=timezone.utc)
            metrics = {
                "commits_last_30_days": 21,
                "open_pull_requests": 3,
                "merged_pull_requests_last_30_days": 5,
                "open_issues": 2,
            }
            weekly = [
                {"week_start": "2026-12-01", "week_end": "2026-12-07", "commits": 4}
            ]
            db.add(RepositorySnapshot(
                repository_id=repository.id,
                user_id=user.id,
                captured_at=captured_at,
                metrics=metrics,
                weekly_commit_activity=weekly,
            ))
            db.commit()

            saved = db.scalar(
                select(RepositorySnapshot).where(
                    RepositorySnapshot.repository_id == repository.id,
                    RepositorySnapshot.user_id == user.id,
                )
            )
            assert saved is not None
            assert saved.metrics == metrics
            assert saved.weekly_commit_activity == weekly
            assert saved.captured_at.replace(tzinfo=timezone.utc) == captured_at
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()
