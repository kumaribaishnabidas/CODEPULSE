from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.activity import MAX_EVENTS, _validated_list, build_activity_timeline


def test_timeline_merges_activity_and_snapshot_events_newest_first():
    commits = [{
        "sha": "abc123",
        "commit": {"message": "Fix cache invalidation\n\nDetails", "author": {"name": "Alice", "date": "2026-12-19T10:00:00Z"}},
        "author": {"login": "alice"},
        "html_url": "https://github.com/acme/app/commit/abc123",
    }]
    issues = [{
        "number": 4, "title": "Document setup", "created_at": "2026-12-20T10:00:00Z",
        "closed_at": "2026-12-21T10:00:00Z", "user": {"login": "bob"},
        "html_url": "https://github.com/acme/app/issues/4",
    }]
    pull_requests = [{
        "number": 5, "title": "Add cache layer", "created_at": "2026-12-22T10:00:00Z",
        "merged_at": "2026-12-24T10:00:00Z", "closed_at": "2026-12-24T10:00:00Z",
        "user": {"login": "alice"}, "html_url": "https://github.com/acme/app/pull/5",
    }]
    snapshots = [SimpleNamespace(
        id="snapshot-1",
        captured_at=datetime(2026, 12, 23, 10, tzinfo=timezone.utc),
        summary={"total_lines": 1200},
        maintenance_health={"score": 88},
        language_profiles=[{"files": 12}],
    )]

    events = build_activity_timeline(commits, issues, snapshots, pull_requests)

    assert [(event["type"], event["action"]) for event in events] == [
        ("pull_request", "merged"),
        ("analysis_snapshot", "captured"),
        ("pull_request", "opened"),
        ("issue", "closed"),
        ("issue", "opened"),
        ("commit", "committed"),
    ]
    assert events[0]["actor"] == "GitHub event"
    assert events[2]["actor"] == "alice"
    assert events[0]["url"].endswith("/pull/5")
    assert events[0]["details"]["number"] == 5
    assert events[0]["details"]["merged_at"] == "2026-12-24T10:00:00+00:00"
    assert events[2]["details"]["creator"] == "alice"
    assert events[-1]["title"] == "Fix cache invalidation"
    assert events[-1]["details"]["sha"] == "abc123"
    assert events[-1]["details"]["message"].startswith("Fix cache invalidation")
    assert events[1]["details"]["maintenance_signal_index"] == 88
    assert events[1]["details"]["files_analyzed"] == 12


def test_closed_unmerged_pull_request_has_closed_lifecycle_event():
    pull_requests = [{
        "number": 9, "title": "Try alternate approach",
        "created_at": "2026-12-20T10:00:00Z", "closed_at": "2026-12-21T10:00:00Z",
        "merged_at": None, "user": {"login": "contributor"},
    }]

    events = build_activity_timeline([], [], [], pull_requests)

    assert [event["action"] for event in events] == ["closed", "opened"]
    assert events[0]["title"] == "Pull request closed: Try alternate approach"


def test_timeline_skips_malformed_records_without_failing_the_feed():
    events = build_activity_timeline(
        [{"sha": "missing-date", "commit": {"author": {"date": "not-a-date"}}}, None],
        [{"number": True, "created_at": "2026-12-20T10:00:00Z"}, {"number": 2, "created_at": "invalid"}],
        [],
        [{"number": "bad", "created_at": "2026-12-20T10:00:00Z"}],
    )

    assert events == []


def test_timeline_is_capped_at_maximum_event_count():
    commits = [
        {"sha": str(index), "commit": {"message": "Change", "author": {"date": f"2026-12-{(index % 28) + 1:02d}T10:00:00Z"}}}
        for index in range(120)
    ]

    events = build_activity_timeline(commits, [], [])

    assert len(events) == MAX_EVENTS


def test_github_list_payload_must_be_an_array():
    assert _validated_list([], "commit") == []
    with pytest.raises(HTTPException) as error:
        _validated_list({"items": []}, "commit")
    assert error.value.status_code == 502


def test_timeline_skips_records_with_malformed_nested_github_objects():
    events = build_activity_timeline(
        [
            {"sha": "bad-commit", "commit": "not-an-object"},
            {"sha": "bad-author", "commit": {"author": "not-an-object"}},
        ],
        [{"number": 9, "title": "Issue", "created_at": "2026-12-20T10:00:00Z", "user": "not-an-object"}],
        [],
        [{"number": 10, "title": "PR", "created_at": "2026-12-20T10:00:00Z", "user": "not-an-object"}],
    )

    assert len(events) == 2
    assert all(event["actor"] == "Unknown contributor" for event in events)
