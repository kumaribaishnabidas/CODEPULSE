import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app


@pytest.fixture
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSession()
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


def register(client, email="profile@example.com", full_name="Profile User"):
    response = client.post(
        "/api/v1/auth/register",
        json={"full_name": full_name, "email": email, "password": "safe-password-123"},
    )
    assert response.status_code == 201
    return response.json()


def test_profile_update_requires_authentication(client):
    response = client.patch("/api/v1/auth/me", json={"full_name": "Updated Name"})

    assert response.status_code == 401


def test_profile_update_changes_name_and_normalizes_email(client):
    tokens = register(client)
    response = client.patch(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
        json={"full_name": "  Updated Name  ", "email": "UPDATED@example.com"},
    )

    assert response.status_code == 200
    assert response.json()["full_name"] == "Updated Name"
    assert response.json()["email"] == "updated@example.com"
    assert "password" not in response.json()
    assert "password_hash" not in response.json()


def test_profile_update_rejects_email_owned_by_another_account(client):
    tokens = register(client)
    register(client, email="other@example.com", full_name="Other User")

    response = client.patch(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
        json={"email": "other@example.com"},
    )

    assert response.status_code == 409


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"full_name": "  "},
        {"full_name": "A"},
        {"email": "not-an-email"},
        {"full_name": "Updated Name", "email": None},
    ],
)
def test_profile_update_rejects_empty_or_invalid_payloads(client, payload):
    tokens = register(client)
    response = client.patch(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
        json=payload,
    )

    assert response.status_code == 422
