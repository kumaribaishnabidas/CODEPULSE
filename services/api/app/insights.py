"""Live repository insights computed from GitHub API responses."""
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select

from .snapshot_retention import prune_snapshot_history
from sqlalchemy.orm import Session

from .auth import current_user
from .database import get_db
from .github_integration import API, repository_access_token, headers
from .models import GitHubConnection, Repository, RepositorySnapshot, User
from .rate_limit import rate_limit_auth_endpoint

router = APIRouter(prefix="/api/v1/repositories", tags=["repository intelligence"])


def _get(client: httpx.Client, url: str, token: str, params: dict | None = None):
    response = client.get(url, headers=headers(token), params=params)
    if response.status_code == 401:
        raise HTTPException(401, "GitHub authorization was revoked. Reconnect GitHub.")
    if response.status_code == 403 and response.headers.get("X-RateLimit-Remaining") == "0":
        raise HTTPException(429, "GitHub API rate limit reached. Try again later.")
    response.raise_for_status()
    return response.json()


def _search_count(client: httpx.Client, token: str, query: str) -> int:
    result = _get(client, f"{API}/search/issues", token, {"q": query, "per_page": 1})
    return int(result.get("total_count", 0))


def _commit_count(client: httpx.Client, token: str, query: str) -> int:
    result = _get(client, f"{API}/search/commits", token, {"q": query, "per_page": 1})
    return int(result.get("total_count", 0))


def _weekly_commit_counts(client: httpx.Client, token: str, repository: str, today=None) -> list[dict]:
    """Return four complete, non-overlapping seven-day commit search buckets."""
    end_date = today or datetime.now(timezone.utc).date()
    first_start = end_date - timedelta(days=27)
    buckets = []
    for index in range(4):
        start = first_start + timedelta(days=index * 7)
        end = start + timedelta(days=6)
        count = _commit_count(
            client,
            token,
            f"repo:{repository} committer-date:{start.isoformat()}..{end.isoformat()}",
        )
        buckets.append({"week_start": start.isoformat(), "week_end": end.isoformat(), "commits": count})
    return buckets


@router.get("/{repository_id}/insights", dependencies=[Depends(rate_limit_auth_endpoint("repository_insights", 10, 300))])
def repository_insights(
    repository_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    repository = db.scalar(
        select(Repository).where(
            Repository.id == repository_id,
            Repository.user_id == user.id,
        )
    )
    if not repository:
        raise HTTPException(404, "Repository not found in this workspace")

    connection = db.scalar(
        select(GitHubConnection).where(GitHubConnection.user_id == user.id)
    )
    token = repository_access_token(connection, repository)
    since = (datetime.now(timezone.utc) - timedelta(days=30)).date().isoformat()
    encoded_name = quote(repository.full_name, safe="/")
    base = f"{API}/repos/{encoded_name}"

    try:
        with httpx.Client(timeout=20) as client:
            commit_search = _commit_count(
                client, token,
                f"repo:{repository.full_name} committer-date:>={since}",
            )
            weekly_commit_activity = _weekly_commit_counts(
                client, token, repository.full_name,
            )
            open_pr_count = _search_count(
                client, token, f"repo:{repository.full_name} is:pr is:open"
            )
            merged_pr_count = _search_count(
                client, token,
                f"repo:{repository.full_name} is:pr is:merged merged:>={since}",
            )
            open_issue_count = _search_count(
                client, token, f"repo:{repository.full_name} is:issue is:open"
            )
            recent_commits = _get(client, f"{base}/commits", token, {"per_page": 5})
            recent_pulls = _get(
                client, f"{base}/pulls", token,
                {"state": "all", "sort": "updated", "direction": "desc", "per_page": 5},
            )
            recent_issues = _get(
                client, f"{base}/issues", token,
                {"state": "open", "sort": "updated", "direction": "desc", "per_page": 10},
            )
    except HTTPException:
        raise
    except httpx.HTTPStatusError as exc:
        status = exc.response.status_code
        if status == 404:
            raise HTTPException(404, "GitHub repository is no longer accessible")
        raise HTTPException(502, "GitHub could not provide repository insights")
    except httpx.HTTPError:
        raise HTTPException(502, "Could not reach GitHub. Try again shortly.")

    commits = [
        {
            "sha": item.get("sha", "")[:7],
            "message": (item.get("commit", {}).get("message") or "").splitlines()[0],
            "author": (item.get("author") or {}).get("login")
                or item.get("commit", {}).get("author", {}).get("name")
                or "Unknown",
            "url": item.get("html_url"),
            "date": item.get("commit", {}).get("author", {}).get("date"),
        }
        for item in recent_commits
    ]
    pulls = [
        {
            "number": item.get("number"),
            "title": item.get("title"),
            "state": "merged" if item.get("merged_at") else item.get("state"),
            "author": (item.get("user") or {}).get("login"),
            "url": item.get("html_url"),
            "updated_at": item.get("updated_at"),
        }
        for item in recent_pulls
    ]
    issues = [
        {
            "number": item.get("number"),
            "title": item.get("title"),
            "state": item.get("state"),
            "author": (item.get("user") or {}).get("login"),
            "url": item.get("html_url"),
            "updated_at": item.get("updated_at"),
        }
        for item in recent_issues
        if "pull_request" not in item
    ][:5]

    metrics = {
        "commits_last_30_days": commit_search,
        "open_pull_requests": open_pr_count,
        "merged_pull_requests_last_30_days": merged_pr_count,
        "open_issues": open_issue_count,
    }
    captured_at = datetime.now(timezone.utc)
    db.add(RepositorySnapshot(
        repository_id=repository.id,
        user_id=user.id,
        captured_at=captured_at,
        metrics=metrics,
        weekly_commit_activity=weekly_commit_activity,
    ))
    db.flush()
    prune_snapshot_history(db, RepositorySnapshot, repository.id, user.id)
    db.commit()

    return {
        "repository": {
            "id": repository.id,
            "full_name": repository.full_name,
            "html_url": repository.html_url,
            "default_branch": repository.default_branch,
            "language": repository.language,
            "stars": repository.stars,
            "forks": repository.forks,
        },
        "period": {"days": 30, "since": since},
        "metrics": metrics,
        "weekly_commit_activity": weekly_commit_activity,
        "recent_commits": commits,
        "recent_pull_requests": pulls,
        "recent_issues": issues,
        "source": "GitHub REST API",
        "generated_at": captured_at.isoformat(),
    }


@router.get("/{repository_id}/snapshots")
def repository_snapshots(
    repository_id: str,
    limit: int = Query(default=20, ge=1, le=100),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    repository = db.scalar(
        select(Repository).where(
            Repository.id == repository_id,
            Repository.user_id == user.id,
        )
    )
    if not repository:
        raise HTTPException(404, "Repository not found in this workspace")

    snapshots = db.scalars(
        select(RepositorySnapshot)
        .where(
            RepositorySnapshot.repository_id == repository.id,
            RepositorySnapshot.user_id == user.id,
        )
        .order_by(RepositorySnapshot.captured_at.desc())
        .limit(limit)
    ).all()
    return {
        "repository_id": repository.id,
        "snapshots": [
            {
                "id": snapshot.id,
                "captured_at": snapshot.captured_at.isoformat(),
                "metrics": snapshot.metrics,
                "weekly_commit_activity": snapshot.weekly_commit_activity,
            }
            for snapshot in snapshots
        ],
    }
