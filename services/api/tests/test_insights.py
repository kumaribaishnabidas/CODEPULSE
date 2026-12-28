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


def test_weekly_commit_counts_returns_four_non_overlapping_buckets():
    from datetime import date
    from app.insights import _weekly_commit_counts

    queries = []

    def handler(request):
        queries.append(request.url.params["q"])
        return httpx.Response(200, json={"total_count": len(queries) * 3}, request=request)

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        buckets = _weekly_commit_counts(client, "test-token", "owner/project", date(2026, 12, 28))

    assert len(buckets) == 4
    assert buckets[0] == {"week_start": "2026-12-01", "week_end": "2026-12-07", "commits": 3}
    assert buckets[-1] == {"week_start": "2026-12-22", "week_end": "2026-12-28", "commits": 12}
    assert len(set(queries)) == 4
    assert all("repo:owner/project" in query and "committer-date:" in query for query in queries)


def test_weekly_commit_counts_propagates_github_errors():
    from datetime import date
    from app.insights import _weekly_commit_counts

    def handler(request):
        return httpx.Response(502, request=request)

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        try:
            _weekly_commit_counts(client, "test-token", "owner/project", date(2026, 12, 28))
        except httpx.HTTPStatusError as error:
            assert error.response.status_code == 502
        else:
            raise AssertionError("GitHub errors must not be replaced with fabricated counts")
