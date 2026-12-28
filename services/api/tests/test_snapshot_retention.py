from datetime import datetime, timedelta, timezone

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Repository, RepositorySnapshot, SourceQualitySnapshot, User
from app.snapshot_retention import prune_snapshot_history


def test_snapshot_retention_keeps_newest_records_per_user_and_repository():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            user = User(email="retention@example.com", full_name="Retention", password_hash="unused")
            other = User(email="other-retention@example.com", full_name="Other", password_hash="unused")
            db.add_all([user, other])
            db.flush()
            repository = Repository(
                user_id=user.id, github_repo_id="900", name="retention",
                full_name="owner/retention", html_url="https://github.com/owner/retention",
                default_branch="main",
            )
            db.add(repository)
            db.flush()
            base = datetime(2026, 1, 1, tzinfo=timezone.utc)
            for index in range(105):
                db.add(RepositorySnapshot(
                    repository_id=repository.id, user_id=user.id,
                    captured_at=base + timedelta(minutes=index),
                    metrics={"sequence": index}, weekly_commit_activity=[],
                ))
                db.add(SourceQualitySnapshot(
                    repository_id=repository.id, user_id=user.id,
                    captured_at=base + timedelta(minutes=index),
                    summary={"sequence": index}, maintenance_health={}, language_profiles=[],
                ))
            db.add(SourceQualitySnapshot(
                repository_id=repository.id, user_id=other.id, captured_at=base,
                summary={"sequence": -1}, maintenance_health={}, language_profiles=[],
            ))
            db.flush()

            assert prune_snapshot_history(db, RepositorySnapshot, repository.id, user.id) == 5
            assert prune_snapshot_history(db, SourceQualitySnapshot, repository.id, user.id) == 5
            db.commit()

            repository_history = db.scalars(
                select(RepositorySnapshot).where(RepositorySnapshot.user_id == user.id)
                .order_by(RepositorySnapshot.captured_at.desc())
            ).all()
            quality_history = db.scalars(
                select(SourceQualitySnapshot).where(SourceQualitySnapshot.repository_id == repository.id)
                .order_by(SourceQualitySnapshot.captured_at.desc())
            ).all()
            assert len(repository_history) == 100
            assert repository_history[0].metrics["sequence"] == 104
            assert repository_history[-1].metrics["sequence"] == 5
            assert len([item for item in quality_history if item.user_id == user.id]) == 100
            assert any(item.user_id == other.id for item in quality_history)
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_snapshot_retention_rejects_zero_or_negative_limits():
    engine = create_engine("sqlite://", poolclass=StaticPool)
    try:
        with Session(engine) as db:
            for keep in (0, -1):
                try:
                    prune_snapshot_history(db, RepositorySnapshot, "repo", "user", keep=keep)
                except ValueError as exc:
                    assert "at least one" in str(exc)
                else:
                    raise AssertionError("Invalid retention limits must be rejected")
    finally:
        engine.dispose()
