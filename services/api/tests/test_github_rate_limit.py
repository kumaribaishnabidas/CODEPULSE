import httpx
import pytest
from fastapi import HTTPException

from app.github_integration import raise_for_github_rate_limit


@pytest.mark.parametrize(
    ("status", "headers", "retry_after"),
    [
        (403, {"X-RateLimit-Remaining": "0", "Retry-After": "37"}, "37"),
        (403, {"Retry-After": "12"}, "12"),
        (429, {"Retry-After": "9"}, "9"),
        (429, {}, None),
    ],
)
def test_github_primary_and_secondary_rate_limits_become_retryable_429(
    status, headers, retry_after
):
    response = httpx.Response(status, headers=headers)

    with pytest.raises(HTTPException) as error:
        raise_for_github_rate_limit(response)

    assert error.value.status_code == 429
    assert (error.value.headers or {}).get("Retry-After") == retry_after


def test_github_permission_denial_is_not_misreported_as_rate_limit():
    response = httpx.Response(403, headers={"X-RateLimit-Remaining": "42"})

    assert raise_for_github_rate_limit(response) is None
