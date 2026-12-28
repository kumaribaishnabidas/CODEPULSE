from datetime import datetime, timezone

import httpx

from app.contributions import aggregate_contributions, _github_get


def test_aggregate_contributions_counts_commits_prs_and_reviews():
    commits = [
        {"author": {"login": "alice"}, "commit": {"author": {"name": "Alice", "date": "2026-12-20T12:00:00Z"}}},
        {"author": {"login": "alice"}, "commit": {"author": {"name": "Alice", "date": "2026-12-21T12:00:00Z"}}},
        {"author": None, "commit": {"author": {"name": "Bob", "date": "2026-12-22T12:00:00Z"}}},
    ]
    pulls = [{
        "number": 7,
        "user": {"login": "alice"},
        "created_at": "2026-12-19T10:00:00Z",
        "merged_at": "2026-12-21T10:00:00Z",
    }]
    reviews = {7: [
        {"user": {"login": "reviewer"}, "submitted_at": "2026-12-19T16:00:00Z"},
        {"user": {"login": "alice"}, "submitted_at": "2026-12-19T17:00:00Z"},
    ]}

    result = aggregate_contributions(commits, pulls, reviews, datetime(2026, 10, 1, tzinfo=timezone.utc))
    by_login = {row["display_name"]: row for row in result["contributors"]}

    assert by_login["alice"]["commits"] == 2
    assert by_login["alice"]["authored_pull_requests"] == 1
    assert by_login["alice"]["merged_pull_requests"] == 1
    assert by_login["alice"]["reviews_given"] == 1
    assert by_login["reviewer"]["reviews_given"] == 1
    assert by_login["Bob"]["commits"] == 1
    assert result["collaboration"]["average_first_review_hours"] == 6
    assert result["collaboration"]["average_merge_hours"] == 48
    assert sum(item["commits"] for item in result["commit_trend"]) == 3


def test_github_get_maps_auth_failure_to_reconnect_message():
    request = httpx.Request("GET", "https://api.github.com/test")

    def handler(_request):
        return httpx.Response(401, request=request)

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        try:
            _github_get(client, "https://api.github.com/test", "token")
        except Exception as exc:
            assert getattr(exc, "status_code", None) == 401
        else:
            raise AssertionError("Expected an HTTPException")
