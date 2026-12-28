from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.rate_limit import InMemoryRateLimiter, auth_rate_limiter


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

