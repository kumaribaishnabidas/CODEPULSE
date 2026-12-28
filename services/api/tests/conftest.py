import pytest

from app.rate_limit import auth_rate_limiter


@pytest.fixture(autouse=True)
def reset_process_local_auth_rate_limits():
    """Keep tests independent while exercising the real shared limiter."""
    auth_rate_limiter.clear()
    yield
    auth_rate_limiter.clear()
