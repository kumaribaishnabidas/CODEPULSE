from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.auth import current_user
from app.main import app
from fastapi import HTTPException, Request
import pytest

from app.rate_limit import InMemoryRateLimiter, RedisRateLimiter, auth_rate_limiter, rate_limit_auth_endpoint


def test_sliding_window_limiter_allows_limit_then_blocks_until_window_expires(monkeypatch):
    clock = {"now": 100.0}
    monkeypatch.setattr("app.rate_limit.monotonic", lambda: clock["now"])
    limiter = InMemoryRateLimiter()

    assert limiter.check("login:127.0.0.1", 2, 60) is None
    assert limiter.check("login:127.0.0.1", 2, 60) is None
    assert limiter.check("login:127.0.0.1", 2, 60) == 60

    clock["now"] = 161.0
    assert limiter.check("login:127.0.0.1", 2, 60) is None


def test_rate_limiter_keys_are_isolated_by_action_and_client():
    limiter = InMemoryRateLimiter()

    assert limiter.check("login:127.0.0.1", 1, 60) is None
    assert 1 <= limiter.check("login:127.0.0.1", 1, 60) <= 60
    assert limiter.check("register:127.0.0.1", 1, 60) is None
    assert limiter.check("login:127.0.0.2", 1, 60) is None


def test_login_endpoint_returns_429_after_ten_attempts():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    testing_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    auth_rate_limiter.clear()
    try:
        with TestClient(app) as client:
            for _ in range(10):
                response = client.post(
                    "/api/v1/auth/login",
                    json={"email": "missing@example.com", "password": "wrong-password"},
                )
                assert response.status_code == 401

            limited = client.post(
                "/api/v1/auth/login",
                json={"email": "missing@example.com", "password": "wrong-password"},
            )
            assert limited.status_code == 429
            assert int(limited.headers["Retry-After"]) > 0
    finally:
        auth_rate_limiter.clear()
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()

def test_rate_limiter_state_has_a_hard_memory_bound():
    limiter = InMemoryRateLimiter()

    for index in range(10_050):
        limiter.check(f"login:client-{index}", 10, 900)

    assert len(limiter._events) == 10_000

def test_github_app_import_endpoint_returns_429_after_ten_attempts():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    testing_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    auth_rate_limiter.clear()
    try:
        with TestClient(app) as client:
            for _ in range(10):
                response = client.post(
                    "/api/v1/integrations/github/app-import",
                    json={"repository_ids": [123]},
                )
                assert response.status_code == 401

            limited = client.post(
                "/api/v1/integrations/github/app-import",
                json={"repository_ids": [123]},
            )
            assert limited.status_code == 429
            assert int(limited.headers["Retry-After"]) > 0
    finally:
        auth_rate_limiter.clear()
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()




def test_redis_limiter_uses_atomic_script_and_returns_retry_after():
    class FakeRedis:
        def __init__(self, result):
            self.result = result
            self.call = None

        def eval(self, script, key_count, key, limit, window_ms, member):
            self.call = (script, key_count, key, limit, window_ms, member)
            return self.result

    client = FakeRedis(12)
    limiter = RedisRateLimiter(client)

    assert limiter.check("login:127.0.0.1", 10, 900) == 12
    script, key_count, key, limit, window_ms, member = client.call
    assert key_count == 1
    assert key.startswith("codepulse:rate-limit:")
    assert limit == 10
    assert window_ms == 900_000
    assert member
    assert "ZREMRANGEBYSCORE" in script
    assert "redis.call('TIME')" in script


def test_redis_limiter_returns_none_when_request_is_allowed():
    class FakeRedis:
        def eval(self, *args):
            return 0

    assert RedisRateLimiter(FakeRedis()).check("login:127.0.0.1", 10, 900) is None


def test_configured_redis_failure_fails_closed(monkeypatch):
    import app.rate_limit as rate_limit

    class BrokenLimiter:
        def check(self, *args):
            raise ConnectionError("redis unavailable")

    monkeypatch.setattr(rate_limit.settings, "redis_url", "redis://redis.example.com:6379/0")
    monkeypatch.setattr(rate_limit, "_configured_limiter", lambda: BrokenLimiter())
    request = Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/api/v1/auth/login",
            "headers": [],
            "client": ("127.0.0.1", 12345),
            "server": ("testserver", 80),
            "scheme": "http",
            "query_string": b"",
        }
    )

    with pytest.raises(HTTPException) as error:
        rate_limit_auth_endpoint("login", 10, 900)(request)

    assert error.value.status_code == 503
    assert error.value.headers["Retry-After"] == "5"



@pytest.mark.parametrize(
    ("path", "limit"),
    [
        ("/api/v1/repositories/repo-id/insights", 10),
        ("/api/v1/repositories/repo-id/code-quality", 5),
        ("/api/v1/repositories/repo-id/contributions", 10),
        ("/api/v1/repositories/repo-id/work-queue", 20),
    ],
)
def test_expensive_repository_endpoints_are_rate_limited(path, limit):
    def reject_authentication():
        raise HTTPException(status_code=401, detail="Authentication required")

    app.dependency_overrides[current_user] = reject_authentication
    auth_rate_limiter.clear()
    try:
        with TestClient(app) as client:
            for _ in range(limit):
                response = client.get(path)
                assert response.status_code == 401

            limited = client.get(path)
            assert limited.status_code == 429
            assert int(limited.headers["Retry-After"]) > 0
    finally:
        auth_rate_limiter.clear()
        app.dependency_overrides.clear()
