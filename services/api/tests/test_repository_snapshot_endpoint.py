from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.insights import repository_snapshots
from app.models import Repository, RepositorySnapshot, User


def _user(email: str) -> User:
    return User(
        email=email,
        full_name="Snapshot Tester",
        password_hash="not-a-real-password-hash",
    )


def test_snapshot_endpoint_is_user_scoped_newest_first_and_respects_limit():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            owner = _user("owner@example.com")
            other = _user("other@example.com")
            db.add_all([owner, other])
            db.flush()
            repository = Repository(
                user_id=owner.id,
                github_repo_id="123",
                name="sample",
                full_name="owner/sample",
                html_url="https://github.com/owner/sample",
                default_branch="main",
            )
            db.add(repository)
            db.flush()

            base_time = datetime(2026, 12, 20, tzinfo=timezone.utc)
            for index in range(3):
                db.add(RepositorySnapshot(
                    repository_id=repository.id,
                    user_id=owner.id,
                    captured_at=base_time + timedelta(days=index),
                    metrics={"commits_last_30_days": index + 1},
                    weekly_commit_activity=[],
                ))
            # Even a row with the same repository ID must not leak across user scope.
            db.add(RepositorySnapshot(
                repository_id=repository.id,
                user_id=other.id,
                captured_at=base_time + timedelta(days=10),
                metrics={"commits_last_30_days": 999},
                weekly_commit_activity=[],
            ))
            db.commit()

            result = repository_snapshots(
                repository_id=repository.id,
                limit=2,
                user=owner,
                db=db,
            )
            assert result["repository_id"] == repository.id
            assert [row["metrics"]["commits_last_30_days"] for row in result["snapshots"]] == [3, 2]
            assert len(result["snapshots"]) == 2
            assert all(row["metrics"]["commits_last_30_days"] != 999 for row in result["snapshots"])

            try:
                repository_snapshots(
                    repository_id=repository.id,
                    limit=2,
                    user=other,
                    db=db,
                )
            except HTTPException as exc:
                assert exc.status_code == 404
            else:
                raise AssertionError("A user must not read another user's repository snapshots")
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()
