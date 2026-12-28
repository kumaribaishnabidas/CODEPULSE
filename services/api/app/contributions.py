"""Bounded GitHub contribution and collaboration analytics.

Metrics describe observable repository events, not individual productivity or code quality.
"""
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import current_user
from .database import get_db
from .github_integration import API, repository_access_token, headers
from .models import GitHubConnection, Repository, User
from .rate_limit import rate_limit_auth_endpoint

router = APIRouter(prefix="/api/v1/repositories", tags=["contribution analytics"])
WINDOW_DAYS = 90
MAX_COMMITS = 100
MAX_PULL_REQUESTS = 50
MAX_REVIEW_LOOKUPS = 15


def _github_get(client: httpx.Client, url: str, token: str, params: dict | None = None):
    response = client.get(url, headers=headers(token), params=params)
    if response.status_code == 401:
        raise HTTPException(401, "GitHub authorization was revoked. Reconnect GitHub.")
    if response.status_code == 403 and response.headers.get("X-RateLimit-Remaining") == "0":
        raise HTTPException(429, "GitHub API rate limit reached. Try again later.")
    response.raise_for_status()
    return response.json()


def _parse_date(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
    except (AttributeError, TypeError, ValueError):
        return None


def aggregate_contributions(commits, pull_requests, reviews_by_pr, since):
    """Aggregate bounded GitHub API records into transparent contributor signals."""
    contributors = defaultdict(lambda: {
        "login": None, "display_name": "Unknown contributor", "commits": 0,
        "authored_pull_requests": 0, "merged_pull_requests": 0, "reviews_given": 0,
    })
    weekly = defaultdict(int)
    first_review_hours = []
    merge_hours = []

    for item in commits:
        author = item.get("author") or {}
        commit_author = (item.get("commit") or {}).get("author") or {}
        login = author.get("login")
        key = login or commit_author.get("name") or "unknown"
        row = contributors[key]
        row["login"] = login
        row["display_name"] = login or commit_author.get("name") or "Unknown contributor"
        row["commits"] += 1
        committed_at = _parse_date(commit_author.get("date"))
        if committed_at:
            week_start = (committed_at.date() - timedelta(days=committed_at.weekday())).isoformat()
            weekly[week_start] += 1

    for pull in pull_requests:
        author = (pull.get("user") or {}).get("login")
        if author:
            row = contributors[author]
            row["login"] = author
            row["display_name"] = author
            row["authored_pull_requests"] += 1
        created = _parse_date(pull.get("created_at"))
        merged = _parse_date(pull.get("merged_at"))
        if merged and created and merged >= created:
            merge_hours.append((merged - created).total_seconds() / 3600)
            if author:
                contributors[author]["merged_pull_requests"] += 1

        pull_reviews = reviews_by_pr.get(pull.get("number"), [])
        submitted = []
        for review in pull_reviews:
            reviewer = (review.get("user") or {}).get("login")
            if reviewer:
                row = contributors[reviewer]
                row["login"] = reviewer
                row["display_name"] = reviewer
                row["reviews_given"] += 1
            reviewed_at = _parse_date(review.get("submitted_at"))
            if reviewed_at and (not author or reviewer != author):
                submitted.append(reviewed_at)
        if created and submitted:
            first_review = min(submitted)
            if first_review >= created:
                first_review_hours.append((first_review - created).total_seconds() / 3600)

    ordered = sorted(
        contributors.values(),
        key=lambda row: (-row["commits"], -row["authored_pull_requests"], -row["reviews_given"], row["display_name"].lower()),
    )
    return {
        "contributors": ordered,
        "commit_trend": [{"week_start": week, "commits": weekly[week]} for week in sorted(weekly)],
        "collaboration": {
            "pull_requests_in_sample": len(pull_requests),
            "reviewed_pull_requests": len(first_review_hours),
            "average_first_review_hours": round(sum(first_review_hours) / len(first_review_hours), 1) if first_review_hours else None,
            "merged_pull_requests_with_duration": len(merge_hours),
            "average_merge_hours": round(sum(merge_hours) / len(merge_hours), 1) if merge_hours else None,
        },
        "methodology": {
            "window_days": WINDOW_DAYS,
            "commit_limit": MAX_COMMITS,
            "pull_request_limit": MAX_PULL_REQUESTS,
            "review_lookup_limit": MAX_REVIEW_LOOKUPS,
            "notes": [
                "Contributor identities use GitHub login when available; commits without a linked GitHub account use the commit author name.",
                "Commit counts are bounded to the first 100 commits returned for the 90-day window.",
                "Pull request and review metrics use a bounded sample of recently updated pull requests.",
                "Review latency is time from pull request creation to the first submitted review by someone other than its author.",
                "These event counts are not measures of individual productivity, effort, skill, or code quality.",
            ],
        },
    }


@router.get("/{repository_id}/contributions", dependencies=[Depends(rate_limit_auth_endpoint("repository_contributions", 10, 300))])
def repository_contributions(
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
            commits = _github_get(client, f"{base}/commits", token, {"since": since, "per_page": MAX_COMMITS})
            pulls = _github_get(
                client, f"{base}/pulls", token,
                {"state": "all", "sort": "updated", "direction": "desc", "per_page": MAX_PULL_REQUESTS},
            )
            reviews_by_pr = {}
            for pull in pulls[:MAX_REVIEW_LOOKUPS]:
                number = pull.get("number")
                if number is not None:
                    reviews_by_pr[number] = _github_get(
                        client, f"{base}/pulls/{number}/reviews", token, {"per_page": 100}
                    )
    except HTTPException:
        raise
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(404, "GitHub repository is no longer accessible")
        raise HTTPException(502, "GitHub could not provide contribution analytics")
    except httpx.HTTPError:
        raise HTTPException(502, "Could not reach GitHub. Try again shortly.")

    result = aggregate_contributions(commits, pulls, reviews_by_pr, since_dt)
    result.update({
        "repository": repository.full_name,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "scope": {
            "commits_returned": len(commits),
            "commit_sample_capped": len(commits) == MAX_COMMITS,
            "pull_requests_returned": len(pulls),
            "review_lookups_performed": len(reviews_by_pr),
            "reviews_sampled": len(reviews_by_pr) < len(pulls),
        },
    })
    return result
