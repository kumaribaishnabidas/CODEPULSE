from datetime import datetime, timezone

from app.work_queue import build_work_queue


def test_work_queue_classifies_stale_prs_review_requests_and_issues():
    now = datetime(2026, 12, 28, 12, tzinfo=timezone.utc)
    pulls = [
        {
            "number": 12, "title": "Stale PR", "user": {"login": "alice"},
            "updated_at": "2026-12-10T12:00:00Z", "html_url": "https://github.com/o/r/pull/12",
            "assignees": [], "labels": [{"name": "bug"}], "requested_reviewers": [{"login": "bob"}],
            "draft": True,
        },
        {
            "number": 13, "title": "Fresh PR", "user": {"login": "carol"},
            "updated_at": "2026-12-27T12:00:00Z", "html_url": "https://github.com/o/r/pull/13",
            "assignees": [{"login": "carol"}], "labels": [], "requested_reviewers": [],
            "draft": False,
        },
    ]
    issues = [
        {
            "number": 20, "title": "Old issue", "user": {"login": "dave"},
            "updated_at": "2026-12-01T12:00:00Z", "html_url": "https://github.com/o/r/issues/20",
            "assignees": [], "labels": [],
        },
        {
            "number": 21, "title": "Issue with owner", "user": {"login": "erin"},
            "updated_at": "2026-12-27T12:00:00Z", "html_url": "https://github.com/o/r/issues/21",
            "assignees": [{"login": "erin"}], "labels": [],
        },
        {
            "number": 22, "title": "PR duplicated by issues endpoint",
            "pull_request": {"url": "https://api.github.com/repos/o/r/pulls/22"},
            "updated_at": "2026-12-01T12:00:00Z", "assignees": [],
        },
    ]

    result = build_work_queue(pulls, issues, now)

    assert result["summary"]["stale_pull_requests"] == 1
    assert result["summary"]["pull_requests_awaiting_requested_reviewers"] == 1
    assert result["summary"]["draft_pull_requests"] == 1
    assert result["summary"]["stale_issues"] == 1
    assert result["summary"]["unassigned_issues"] == 1
    assert result["summary"]["open_issues_sampled"] == 2
    assert result["queues"]["stale_pull_requests"][0]["number"] == 12
    assert result["queues"]["awaiting_review"][0]["requested_reviewers"] == ["bob"]


def test_invalid_updated_timestamp_does_not_crash_work_queue():
    result = build_work_queue(
        [{"number": 1, "updated_at": "not-a-date", "assignees": []}],
        [],
        datetime(2026, 12, 28, tzinfo=timezone.utc),
    )
    assert result["summary"]["stale_pull_requests"] == 0
