"""Bounded, read-only repository activity timeline."""

from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import current_user
from .database import get_db
from .github_integration import API, headers, raise_for_github_rate_limit, repository_access_token
from .models import GitHubConnection, Repository, SourceQualitySnapshot, User
from .rate_limit import rate_limit_auth_endpoint

router = APIRouter(prefix="/api/v1/repositories", tags=["repository activity"])
WINDOW_DAYS = 90
MAX_COMMITS = 50
MAX_ISSUES = 50
MAX_PULL_REQUESTS = 50
MAX_SNAPSHOTS = 30
MAX_EVENTS = 100


def _parse_date(value):
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
    except (ValueError, OverflowError):
        return None


def _event(event_id, event_type, action, title, actor, occurred, url, details=None):
    return {
        "id": event_id,
        "type": event_type,
        "action": action,
        "title": title[:180],
        "actor": actor,
        "occurred_at": occurred.isoformat(),
        "url": url if isinstance(url, str) else None,
        "source": "GitHub",
        "details": details or {},
    }


def build_activity_timeline(commits, issues, snapshots, pull_requests=None):
    """Normalize records into a newest-first feed, including lifecycle transitions."""
    events = []
    for commit in commits:
        if not isinstance(commit, dict):
            continue
        details = commit.get("commit")
        if not isinstance(details, dict):
            continue
        author = commit.get("author")
        author = author if isinstance(author, dict) else {}
        commit_author = details.get("author")
        commit_author = commit_author if isinstance(commit_author, dict) else {}
        occurred = _parse_date(commit_author.get("date"))
        sha = commit.get("sha")
        if not occurred or not isinstance(sha, str) or not sha:
            continue
        message = details.get("message")
        if not isinstance(message, str) or not message.strip():
            message = "Commit"
        events.append(_event(
            "commit:" + sha, "commit", "committed", message.splitlines()[0],
            author.get("login") or commit_author.get("name") or "Unknown contributor",
            occurred, commit.get("html_url"),
            {
                "sha": sha,
                "message": message[:4000],
                "author": author.get("login") or commit_author.get("name"),
                "commit_date": occurred.isoformat(),
            },
        ))

    for item in issues:
        if not isinstance(item, dict) or isinstance(item.get("pull_request"), dict):
            continue
        occurred = _parse_date(item.get("created_at"))
        number = item.get("number")
        if not occurred or isinstance(number, bool) or not isinstance(number, int):
            continue
        user_data = item.get("user")
        user_data = user_data if isinstance(user_data, dict) else {}
        actor = user_data.get("login") or "Unknown contributor"
        title = item.get("title") if isinstance(item.get("title"), str) else "Untitled issue"
        url = item.get("html_url")
        events.append(_event(
            f"issue:{number}:opened", "issue", "opened",
            f"Issue opened: {title}", actor, occurred, url,
            {
                "number": number,
                "title": title,
                "state": item.get("state") if item.get("state") in ("open", "closed") else None,
                "creator": actor,
                "created_at": occurred.isoformat(),
                "closed_at": item.get("closed_at") if isinstance(item.get("closed_at"), str) else None,
            },
        ))
        closed = _parse_date(item.get("closed_at"))
        if closed:
            events.append(_event(
                f"issue:{number}:closed", "issue", "closed",
                f"Issue closed: {title}", "GitHub event", closed, url,
                {
                    "number": number,
                    "title": title,
                    "state": "closed",
                    "creator": actor,
                    "created_at": occurred.isoformat(),
                    "closed_at": closed.isoformat(),
                },
            ))

    for pull in pull_requests or []:
        if not isinstance(pull, dict):
            continue
        number = pull.get("number")
        created = _parse_date(pull.get("created_at"))
        if isinstance(number, bool) or not isinstance(number, int) or not created:
            continue
        user_data = pull.get("user")
        user_data = user_data if isinstance(user_data, dict) else {}
        actor = user_data.get("login") or "Unknown contributor"
        title = pull.get("title") if isinstance(pull.get("title"), str) else "Untitled pull request"
        url = pull.get("html_url")
        events.append(_event(
            f"pull-request:{number}:opened", "pull_request", "opened",
            f"Pull request opened: {title}", actor, created, url,
            {
                "number": number,
                "title": title,
                "state": pull.get("state") if pull.get("state") in ("open", "closed") else None,
                "creator": actor,
                "created_at": created.isoformat(),
                "closed_at": pull.get("closed_at") if isinstance(pull.get("closed_at"), str) else None,
                "merged_at": pull.get("merged_at") if isinstance(pull.get("merged_at"), str) else None,
            },
        ))
        merged = _parse_date(pull.get("merged_at"))
        closed = _parse_date(pull.get("closed_at"))
        if merged:
            events.append(_event(
                f"pull-request:{number}:merged", "pull_request", "merged",
                f"Pull request merged: {title}", "GitHub event", merged, url,
                {
                    "number": number,
                    "title": title,
                    "state": "closed",
                    "creator": actor,
                    "created_at": created.isoformat(),
                    "closed_at": closed.isoformat() if closed else None,
                    "merged_at": merged.isoformat(),
                },
            ))
        elif closed:
            events.append(_event(
                f"pull-request:{number}:closed", "pull_request", "closed",
                f"Pull request closed: {title}", "GitHub event", closed, url,
                {
                    "number": number,
                    "title": title,
                    "state": "closed",
                    "creator": actor,
                    "created_at": created.isoformat(),
                    "closed_at": closed.isoformat(),
                    "merged_at": None,
                },
            ))

    for snapshot in snapshots:
        occurred = snapshot.captured_at
        if occurred.tzinfo is None:
            occurred = occurred.replace(tzinfo=timezone.utc)
        events.append({
            "id": "snapshot:" + snapshot.id,
            "type": "analysis_snapshot",
            "action": "captured",
            "title": "Source analysis snapshot captured",
            "actor": "CODEPULSE",
            "occurred_at": occurred.astimezone(timezone.utc).isoformat(),
            "url": None,
            "source": "CODEPULSE",
            "details": {
                "maintenance_signal_index": (snapshot.maintenance_health or {}).get("score"),
                "files_analyzed": sum(profile.get("files", 0) for profile in (getattr(snapshot, "language_profiles", None) or []) if isinstance(profile, dict)),
                "total_lines": (snapshot.summary or {}).get("total_lines"),
            },
        })

    events.sort(key=lambda event: (event["occurred_at"], event["id"]), reverse=True)
    return events[:MAX_EVENTS]


def _validated_list(payload, label):
    if not isinstance(payload, list):
        raise HTTPException(502, f"GitHub returned an invalid {label} list.")
    return payload


@router.get("/{repository_id}/activity", dependencies=[Depends(rate_limit_auth_endpoint("repository_activity", 10, 300))])
def repository_activity(
    repository_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    repository = db.scalar(
        select(Repository).where(Repository.id == repository_id, Repository.user_id == user.id)
    )
    if not repository:
        raise HTTPException(404, "Repository not found in this workspace")

    connection = db.scalar(select(GitHubConnection).where(GitHubConnection.user_id == user.id))
    token = repository_access_token(connection, repository)
    since_dt = datetime.now(timezone.utc) - timedelta(days=WINDOW_DAYS)
    since = since_dt.isoformat().replace("+00:00", "Z")
    repo_path = quote(repository.full_name, safe="/")
    base = f"{API}/repos/{repo_path}"

    try:
        with httpx.Client(timeout=20) as client:
            commits = _validated_list(
                _github_get(client, f"{base}/commits", token, {"since": since, "per_page": MAX_COMMITS}),
                "commit",
            )
            issues = _validated_list(
                _github_get(
                    client, f"{base}/issues", token,
                    {"state": "all", "since": since, "sort": "updated", "direction": "desc", "per_page": MAX_ISSUES},
                ),
                "issue",
            )
            pull_requests = _validated_list(
                _github_get(
                    client, f"{base}/pulls", token,
                    {"state": "all", "sort": "updated", "direction": "desc", "per_page": MAX_PULL_REQUESTS},
                ),
                "pull request",
            )
    except HTTPException:
        raise
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(404, "GitHub repository is no longer accessible")
        raise HTTPException(502, "GitHub could not provide repository activity")
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "Could not retrieve repository activity. Try again shortly.")

    snapshots = db.scalars(
        select(SourceQualitySnapshot)
        .where(
            SourceQualitySnapshot.repository_id == repository.id,
            SourceQualitySnapshot.user_id == user.id,
            SourceQualitySnapshot.captured_at >= since_dt,
        )
        .order_by(SourceQualitySnapshot.captured_at.desc())
        .limit(MAX_SNAPSHOTS)
    ).all()
    issue_items = [item for item in issues if isinstance(item, dict) and not isinstance(item.get("pull_request"), dict)]
    events = [
        event for event in build_activity_timeline(commits, issue_items, snapshots, pull_requests)
        if (_parse_date(event["occurred_at"]) or since_dt) >= since_dt
    ]
    return {
        "repository": repository.full_name,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "events": events,
        "scope": {
            "window_days": WINDOW_DAYS,
            "commits_returned": len(commits),
            "commit_sample_capped": len(commits) == MAX_COMMITS,
            "issues_returned": len(issue_items),
            "issue_records_scanned": len(issues),
            "issue_sample_capped": len(issues) == MAX_ISSUES,
            "pull_requests_returned": len(pull_requests),
            "pull_request_sample_capped": len(pull_requests) == MAX_PULL_REQUESTS,
            "snapshots_returned": len(snapshots),
            "events_returned": len(events),
            "event_limit": MAX_EVENTS,
        },
        "methodology": [
            "Timeline covers the most recent 90 days and is limited to 50 commits, 50 issues, 50 pull requests, 30 source-analysis snapshots, and 100 rendered events.",
            "Pull requests and issues can produce separate opened and closed or merged events. GitHub provides lifecycle timestamps but does not identify the person who performed each transition in these list responses, so lifecycle actors are labeled GitHub event.",
            "Commits use the Git commit author date. Issue and pull-request records are sampled by recent updates; events outside the 90-day window are filtered out.",
            "Analysis snapshots are local CODEPULSE records. No repository code is executed.",
            "The timeline is a bounded activity view, not a measure of individual productivity or engineering quality.",
        ],
    }


def _github_get(client: httpx.Client, url: str, token: str, params: dict | None = None):
    response = client.get(url, headers=headers(token), params=params)
    if response.status_code == 401:
        raise HTTPException(401, "GitHub authorization was revoked. Reconnect GitHub.")
    raise_for_github_rate_limit(response)
    response.raise_for_status()
    return response.json()
