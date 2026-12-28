from starlette.responses import Response

from app.security_headers import apply_security_headers


def test_api_security_headers_are_applied():
    response = apply_security_headers(Response())

    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    assert response.headers["Permissions-Policy"] == "camera=(), microphone=(), geolocation=()"


def test_existing_security_header_is_not_overwritten():
    response = Response(headers={"X-Frame-Options": "SAMEORIGIN"})

    apply_security_headers(response)

    assert response.headers["X-Frame-Options"] == "SAMEORIGIN"
