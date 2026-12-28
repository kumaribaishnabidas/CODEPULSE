from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.security import create_token, decode_token


@pytest.fixture
def client():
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
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def register(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Refresh User",
            "email": "refresh@example.com",
            "password": "safe-password-123",
        },
    )
    assert response.status_code == 201
    return response.json()


def test_refresh_token_rotates_once_and_rejects_replay(client):
    tokens = register(client)

    rotated = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert rotated.status_code == 200
    assert rotated.json()["refresh_token"] != tokens["refresh_token"]

    replay = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert replay.status_code == 401


def test_refresh_token_subject_must_match_stored_session(client):
    tokens = register(client)
    original_payload = decode_token(tokens["refresh_token"])
    mismatched = create_token(
        "different-user-id",
        "refresh",
        timedelta(days=1),
        original_payload["jti"],
    )

    response = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": mismatched},
    )

    assert response.status_code == 401

def test_logout_all_revokes_every_refresh_session(client):
    first = register(client)
    second = client.post(
        "/api/v1/auth/login",
        json={"email": "refresh@example.com", "password": "safe-password-123"},
    )
    assert second.status_code == 200
    second_tokens = second.json()

    response = client.post(
        "/api/v1/auth/logout-all",
        headers={"Authorization": f"Bearer {first['access_token']}"},
    )
    assert response.status_code == 204

    for refresh_token in (first["refresh_token"], second_tokens["refresh_token"]):
        rejected = client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": refresh_token},
        )
        assert rejected.status_code == 401


def test_logout_all_requires_authentication(client):
    response = client.post("/api/v1/auth/logout-all")

    assert response.status_code == 401



def test_refresh_endpoint_is_rate_limited_after_thirty_attempts(client):
    tokens = register(client)
    for _ in range(30):
        response = client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": tokens["refresh_token"]},
        )
        assert response.status_code in (200, 401)

    limited = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert limited.status_code == 429
    assert int(limited.headers["Retry-After"]) > 0
