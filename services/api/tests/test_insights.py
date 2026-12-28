import httpx

from app.insights import _commit_count, _search_count


def test_commit_count_uses_commit_search_endpoint():
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(200, json={"total_count": 17}, request=request)

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        count = _commit_count(client, "test-token", "repo:owner/project committer-date:>=2026-01-01")

    assert count == 17
    assert requests[0].url.path == "/search/commits"
    assert requests[0].headers["Authorization"] == "Bearer test-token"


def test_issue_count_uses_issue_search_endpoint():
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(200, json={"total_count": 4}, request=request)

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        count = _search_count(client, "test-token", "repo:owner/project is:pr is:open")

    assert count == 4
    assert requests[0].url.path == "/search/issues"
