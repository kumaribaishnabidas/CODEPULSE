from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.github_integration import (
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
