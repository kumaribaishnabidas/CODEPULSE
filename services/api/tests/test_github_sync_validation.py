import pytest
from fastapi import HTTPException

from app.github_integration import validate_sync_repository_payload


def repository(**overrides):
    item = {
        "id": 42,
        "name": "demo",
        "full_name": "owner/demo",
        "html_url": "https://github.com/owner/demo",
        "stargazers_count": 3,
        "forks_count": 1,
        "language": "Python",
    }
    item.update(overrides)
    return item


def test_sync_payload_accepts_valid_repository_records():
    records = [repository()]

    assert validate_sync_repository_payload(records) is records


@pytest.mark.parametrize(
    "payload",
    [
        None,
        {},
        [None],
        [repository(id=True)],
        [repository(id=0)],
        [repository(id="42")],
        [repository(name=" ")],
        [repository(full_name=None)],
        [repository(html_url="http://github.com/owner/demo")],
        [repository(stargazers_count=-1)],
        [repository(forks_count="1")],
        [repository(language=42)],
        [repository(), repository()],
    ],
)
def test_sync_payload_rejects_malformed_records(payload):
    with pytest.raises(HTTPException) as error:
        validate_sync_repository_payload(payload)

    assert error.value.status_code == 502


def test_sync_payload_accepts_empty_repository_list():
    assert validate_sync_repository_payload([]) == []



def test_repository_sync_post_route_targets_sync_handler():
    from fastapi.routing import APIRoute

    from app.github_integration import router, sync_repositories

    route = next(
        route
        for route in router.routes
        if isinstance(route, APIRoute)
        and route.path == "/api/v1/integrations/github/repositories/sync"
        and "POST" in route.methods
    )

    assert route.endpoint is sync_repositories
