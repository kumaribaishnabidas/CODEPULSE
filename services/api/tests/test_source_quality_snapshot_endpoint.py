from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.code_quality import repository_source_quality_snapshots
from app.database import Base
from app.models import Repository, SourceQualitySnapshot, User


def _user(email: str) -> User:
    return User(
        email=email,
        full_name="Quality Snapshot Tester",
        password_hash="not-a-real-password-hash",
    )


def test_source_quality_snapshot_endpoint_is_scoped_and_newest_first():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            owner = _user("quality-owner@example.com")
            other = _user("quality-other@example.com")
            db.add_all([owner, other])
            db.flush()
            repository = Repository(
                user_id=owner.id,
                github_repo_id="456",
                name="quality-sample",
                full_name="owner/quality-sample",
                html_url="https://github.com/owner/quality-sample",
                default_branch="main",
            )
            db.add(repository)
            db.flush()

            base_time = datetime(2026, 12, 20, tzinfo=timezone.utc)
            for index in range(3):
                db.add(SourceQualitySnapshot(
                    repository_id=repository.id,
                    user_id=owner.id,
                    captured_at=base_time + timedelta(days=index),
                    summary={"total_lines": (index + 1) * 100},
                    maintenance_health={"score": 80 + index},
                    language_profiles=[{"language": "py", "files": index + 1}],
                ))
            db.add(SourceQualitySnapshot(
                repository_id=repository.id,
                user_id=other.id,
                captured_at=base_time + timedelta(days=10),
                summary={"total_lines": 9999},
                maintenance_health={"score": 1},
                language_profiles=[],
            ))
            db.commit()

            result = repository_source_quality_snapshots(
                repository_id=repository.id,
                limit=2,
                user=owner,
                db=db,
            )
            assert result["repository_id"] == repository.id
            assert [item["summary"]["total_lines"] for item in result["snapshots"]] == [300, 200]
            assert len(result["snapshots"]) == 2
            assert all(item["summary"]["total_lines"] != 9999 for item in result["snapshots"])

            try:
                repository_source_quality_snapshots(
                    repository_id=repository.id,
                    limit=2,
                    user=other,
                    db=db,
                )
            except HTTPException as exc:
                assert exc.status_code == 404
            else:
                raise AssertionError("A user must not read another user's source-quality history")
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()
