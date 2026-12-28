from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.github_integration import (
    _installation_repositories,
    _public_selected_repositories,
    headers,
    repository_access_token,
)


def test_selected_public_repositories_returns_requested_order():
    available = [
        {"id": 22, "name": "second", "private": False},
        {"id": 11, "name": "first", "private": False},
    ]

    selected = _public_selected_repositories(available, [11, 22])

    assert [item["name"] for item in selected] == ["first", "second"]


def test_private_repository_is_not_importable():
    available = [{"id": 11, "name": "private", "private": True}]

    with pytest.raises(HTTPException) as error:
        _public_selected_repositories(available, [11])

    assert error.value.status_code == 404


def test_repository_not_in_installation_is_not_importable():
    with pytest.raises(HTTPException) as error:
        _public_selected_repositories([], [999])

    assert error.value.status_code == 404


@pytest.mark.parametrize("requested", [[], list(range(1, 102))])
def test_import_requires_between_one_and_one_hundred_repositories(requested):
    with pytest.raises(HTTPException) as error:
        _public_selected_repositories([], requested)

    assert error.value.status_code == 422


def test_duplicate_repository_ids_are_rejected():
    with pytest.raises(HTTPException) as error:
        _public_selected_repositories([], [12, 12])

    assert error.value.status_code == 422


def test_non_positive_repository_ids_are_rejected():
    with pytest.raises(HTTPException) as error:
        _public_selected_repositories([], [0])

    assert error.value.status_code == 422



def test_public_repository_can_use_anonymous_read_access():
    repository = SimpleNamespace(is_private=False)

    assert repository_access_token(None, repository) == ""
    assert "Authorization" not in headers("")


def test_private_repository_requires_a_linked_github_connection():
    repository = SimpleNamespace(is_private=True)

    with pytest.raises(HTTPException) as error:
        repository_access_token(None, repository)

    assert error.value.status_code == 409


def test_github_headers_include_bearer_only_when_token_exists():
    assert headers("installation-token")["Authorization"] == "Bearer installation-token"
    assert "Authorization" not in headers("")



def test_installation_repository_discovery_rejects_truncated_page_limit(monkeypatch):
    class Response:
        status_code = 200

        def raise_for_status(self):
            return None

        def json(self):
            return {"repositories": [{"id": index, "private": False} for index in range(100)]}

    class Client:
        def __init__(self, timeout):
            self.pages = []

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url, params, headers):
            self.pages.append(params["page"])
            return Response()

    clients = []

    def make_client(timeout):
        client = Client(timeout)
        clients.append(client)
        return client

    monkeypatch.setattr("app.github_integration.httpx.Client", make_client)

    with pytest.raises(HTTPException) as error:
        _installation_repositories("installation-token")

    assert error.value.status_code == 422
    assert clients[0].pages == list(range(1, 11))


def test_installation_repository_discovery_stops_on_short_page(monkeypatch):
    class Response:
        status_code = 200

        def raise_for_status(self):
            return None

        def json(self):
            return {"repositories": [{"id": 1, "private": False}]}

    class Client:
        def __init__(self, timeout):
            self.pages = []

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url, params, headers):
            self.pages.append(params["page"])
            return Response()

    clients = []

    def make_client(timeout):
        client = Client(timeout)
        clients.append(client)
        return client

    monkeypatch.setattr("app.github_integration.httpx.Client", make_client)

    repositories = _installation_repositories("installation-token")

    assert len(repositories) == 1
    assert clients[0].pages == [1]
