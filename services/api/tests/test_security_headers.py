from fastapi.testclient import TestClient
from starlette.responses import Response

from app.main import app
from app.security_headers import apply_security_headers


def assert_security_headers(response):
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    assert response.headers["Permissions-Policy"] == "camera=(), microphone=(), geolocation=()"


def test_api_security_headers_are_applied():
    response = apply_security_headers(Response())

    assert_security_headers(response)


def test_existing_security_header_is_not_overwritten():
    response = Response(headers={"X-Frame-Options": "SAMEORIGIN"})

    apply_security_headers(response)

    assert response.headers["X-Frame-Options"] == "SAMEORIGIN"


def test_fastapi_app_adds_security_headers_to_success_responses():
    response = TestClient(app).get("/openapi.json")

    assert response.status_code == 200
    assert_security_headers(response)


def test_fastapi_app_adds_security_headers_to_not_found_responses():
    response = TestClient(app).get("/route-that-does-not-exist")

    assert response.status_code == 404
    assert_security_headers(response)
