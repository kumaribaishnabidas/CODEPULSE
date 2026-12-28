from datetime import datetime, timedelta, timezone
import base64

from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.code_quality import repository_code_quality, repository_source_quality_snapshots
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



def test_successful_source_analysis_persists_snapshot(monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            user = _user("quality-persist@example.com")
            db.add(user)
            db.flush()
            repository = Repository(
                user_id=user.id,
                github_repo_id="789",
                name="persist-sample",
                full_name="owner/persist-sample",
                html_url="https://github.com/owner/persist-sample",
                default_branch="main",
            )
            db.add(repository)
            db.flush()

            def fake_github_get(client, url, token, params=None):
                if "/git/trees/" in url:
                    return {"tree": [{
                        "type": "blob",
                        "size": 40,
                        "path": "src/sample.py",
                        "sha": "blob-sha",
                    }]}
                return {"content": base64.b64encode(
                    b"def sample(value):\n    if value:\n        return True\n    return False\n"
                ).decode("ascii")}

            monkeypatch.setattr("app.code_quality._github_get", fake_github_get)
            monkeypatch.setattr("app.code_quality.repository_access_token", lambda connection, repo: "test-token")

            result = repository_code_quality(
                repository_id=repository.id,
                user=user,
                db=db,
            )
            saved = db.scalar(select(SourceQualitySnapshot).where(
                SourceQualitySnapshot.repository_id == repository.id,
                SourceQualitySnapshot.user_id == user.id,
            ))
            assert saved is not None
            assert saved.summary == result["summary"]
            assert saved.maintenance_health == result["maintenance_health"]
            assert saved.language_profiles == result["language_profiles"]
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_source_analysis_reports_sample_coverage_and_truncation(monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            user = _user("quality-coverage@example.com")
            db.add(user)
            db.flush()
            repository = Repository(
                user_id=user.id,
                github_repo_id="987",
                name="coverage-sample",
                full_name="owner/coverage-sample",
                html_url="https://github.com/owner/coverage-sample",
                default_branch="main",
            )
            db.add(repository)
            db.flush()

            def fake_github_get(client, url, token, params=None):
                if "/git/trees/" in url:
                    return {"tree": [
                        {"type": "blob", "size": 20, "path": "a.py", "sha": "a"},
                        {"type": "blob", "size": 20, "path": "b.py", "sha": "b"},
                    ]}
                return {"content": base64.b64encode(b"def ok():\\n    return True\\n").decode("ascii")}

            monkeypatch.setattr("app.code_quality.MAX_FILES", 1)
            monkeypatch.setattr("app.code_quality._github_get", fake_github_get)
            monkeypatch.setattr("app.code_quality.repository_access_token", lambda connection, repo: "test-token")

            result = repository_code_quality(repository_id=repository.id, user=user, db=db)

            assert result["scope"]["files_available"] == 2
            assert result["scope"]["files_analyzed"] == 1
            assert result["scope"]["coverage_percent"] == 50.0
            assert result["scope"]["truncated"] is True
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_source_analysis_coverage_is_null_when_no_eligible_files(monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            user = _user("quality-empty@example.com")
            db.add(user)
            db.flush()
            repository = Repository(
                user_id=user.id,
                github_repo_id="988",
                name="empty-sample",
                full_name="owner/empty-sample",
                html_url="https://github.com/owner/empty-sample",
                default_branch="main",
            )
            db.add(repository)
            db.flush()

            def fake_github_get(client, url, token, params=None):
                if "/git/trees/" in url:
                    return {"tree": []}
                raise AssertionError("No blob should be fetched for an empty source tree")

            monkeypatch.setattr("app.code_quality._github_get", fake_github_get)
            monkeypatch.setattr("app.code_quality.repository_access_token", lambda connection, repo: "test-token")

            result = repository_code_quality(repository_id=repository.id, user=user, db=db)

            assert result["scope"]["files_available"] == 0
            assert result["scope"]["files_analyzed"] == 0
            assert result["scope"]["coverage_percent"] is None
            assert result["scope"]["truncated"] is False
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()
