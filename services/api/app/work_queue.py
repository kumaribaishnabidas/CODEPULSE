"""Actionable repository work queue derived from open GitHub pull requests and issues."""
from datetime import datetime, timezone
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

router = APIRouter(prefix="/api/v1/repositories", tags=["repository work queue"])
MAX_ITEMS = 50
STALE_PR_DAYS = 7
STALE_ISSUE_DAYS = 14


def _github_get(client: httpx.Client, url: str, token: str, params: dict):
    response = client.get(url, headers=headers(token), params=params)
    if response.status_code == 401:
        raise HTTPException(401, "GitHub authorization was revoked. Reconnect GitHub.")
    if response.status_code == 403 and response.headers.get("X-RateLimit-Remaining") == "0":
        raise HTTPException(429, "GitHub API rate limit reached. Try again later.")
    response.raise_for_status()
    return response.json()


def _age_days(value: str | None, now: datetime) -> int | None:
    if not value:
        return None
    try:
        updated = datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
        return max(0, (now - updated).days)
    except (AttributeError, TypeError, ValueError):
        return None


def build_work_queue(pulls, issues, now=None):
    now = now or datetime.now(timezone.utc)
    stale_prs = []
    review_requested = []
    draft_prs = []
    stale_issues = []
    unassigned_issues = []

    def summarize(item, kind):
        age = _age_days(item.get("updated_at"), now)
        return {
            "number": item.get("number"),
            "title": item.get("title") or "Untitled",
            "author": (item.get("user") or {}).get("login"),
            "assignee": (item.get("assignee") or {}).get("login"),
            "assignees": [person.get("login") for person in item.get("assignees") or [] if person.get("login")],
            "labels": [label.get("name") for label in item.get("labels") or [] if label.get("name")],
            "updated_at": item.get("updated_at"),
            "days_since_update": age,
            "url": item.get("html_url"),
            "kind": kind,
        }

    for pull in pulls:
        item = summarize(pull, "pull_request")
        if item["days_since_update"] is not None and item["days_since_update"] >= STALE_PR_DAYS:
            stale_prs.append(item)
        if pull.get("requested_reviewers"):
            item["requested_reviewers"] = [
                person.get("login") for person in pull.get("requested_reviewers", []) if person.get("login")
            ]
            review_requested.append(item)
        if pull.get("draft"):
            draft_prs.append(item)

    for issue in issues:
        if "pull_request" in issue:
            continue
        item = summarize(issue, "issue")
        if item["days_since_update"] is not None and item["days_since_update"] >= STALE_ISSUE_DAYS:
            stale_issues.append(item)
        if not item["assignees"]:
            unassigned_issues.append(item)

    return {
        "summary": {
            "open_pull_requests_sampled": len(pulls),
            "open_issues_sampled": len([item for item in issues if "pull_request" not in item]),
            "stale_pull_requests": len(stale_prs),
            "pull_requests_awaiting_requested_reviewers": len(review_requested),
            "draft_pull_requests": len(draft_prs),
            "stale_issues": len(stale_issues),
            "unassigned_issues": len(unassigned_issues),
        },
        "queues": {
            "stale_pull_requests": stale_prs,
            "awaiting_review": review_requested,
            "draft_pull_requests": draft_prs,
            "stale_issues": stale_issues,
            "unassigned_issues": unassigned_issues,
        },
        "methodology": {
            "item_limit_per_type": MAX_ITEMS,
            "stale_pull_request_days": STALE_PR_DAYS,
            "stale_issue_days": STALE_ISSUE_DAYS,
            "notes": [
                "Only the 50 least recently updated open pull requests and 50 least recently updated open issues are inspected to prioritize aging work.",
                "A pull request is listed as awaiting review only when GitHub reports requested reviewers.",
                "Staleness is measured from updated_at, not from creation time.",
                "Queues can overlap; for example, a pull request can be both stale and awaiting review.",
                "This is a triage aid, not a judgment of contributor performance.",
            ],
        },
        "generated_at": now.isoformat(),
    }


@router.get("/{repository_id}/work-queue", dependencies=[Depends(rate_limit_auth_endpoint("repository_work_queue", 20, 60))])
def repository_work_queue(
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
    base = f"{API}/repos/{quote(repository.full_name, safe='/')}"
    try:
        with httpx.Client(timeout=20) as client:
            pulls = _github_get(
                client, f"{base}/pulls", token,
                {"state": "open", "sort": "updated", "direction": "asc", "per_page": MAX_ITEMS},
            )
            issues = _github_get(
                client, f"{base}/issues", token,
                {"state": "open", "sort": "updated", "direction": "asc", "per_page": MAX_ITEMS},
            )
    except HTTPException:
        raise
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(404, "GitHub repository is no longer accessible")
        raise HTTPException(502, "GitHub could not provide the repository work queue")
    except httpx.HTTPError:
        raise HTTPException(502, "Could not reach GitHub. Try again shortly.")

    result = build_work_queue(pulls, issues)
    result["repository"] = repository.full_name
    result["scope"] = {
        "pull_requests_returned": len(pulls),
        "issues_returned_including_pull_requests": len(issues),
        "sample_may_be_truncated": len(pulls) == MAX_ITEMS or len(issues) == MAX_ITEMS,
    }
    return result
