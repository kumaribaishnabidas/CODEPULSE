"""Read-only GitHub OAuth integration for public repository metadata."""
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode
import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Body, Depends, Header, HTTPException, Query
from fastapi.responses import RedirectResponse
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session
from .auth import current_user
from .config import settings
from .database import get_db
from .models import GitHubConnection, GitHubOAuthState, Repository, User
from .rate_limit import rate_limit_auth_endpoint

router = APIRouter(prefix="/api/v1/integrations/github", tags=["GitHub integration"])
API = "https://api.github.com"

def serializer():
    return URLSafeTimedSerializer(settings.app_secret_key, salt="github-oauth-state")

def cipher():
    if not settings.token_encryption_key:
        raise HTTPException(503, "TOKEN_ENCRYPTION_KEY is not configured")
    try:
        return Fernet(settings.token_encryption_key.encode())
    except (ValueError, TypeError):
        raise HTTPException(503, "TOKEN_ENCRYPTION_KEY is invalid")

def headers(token):
    result = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
    if token:
        result["Authorization"] = f"Bearer {token}"
    return result

def raise_for_github_rate_limit(response: httpx.Response) -> None:
    """Translate GitHub primary and secondary API throttling into a retryable 429."""
    retry_after = response.headers.get("Retry-After")
    primary_limit_exhausted = response.headers.get("X-RateLimit-Remaining") == "0"
    if response.status_code != 429 and not (
        response.status_code == 403 and (primary_limit_exhausted or retry_after)
    ):
        return

    headers_out = {}
    if retry_after and retry_after.isdigit():
        headers_out["Retry-After"] = retry_after
    raise HTTPException(
        429,
        "GitHub API rate limit reached. Try again later.",
        headers=headers_out or None,
    )

def commit_repository_changes(db: Session) -> None:
    """Commit a complete repository sync/import or roll the transaction back."""
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409,
            "Repository data changed concurrently. Retry the synchronization.",
        )
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            503,
            "Repository data could not be saved. No synchronization changes were applied.",
        )


def consume_oauth_state(db: Session, nonce: str, user_id: str) -> bool:
    """Atomically consume a valid OAuth nonce once across all API workers."""
    now = datetime.now(timezone.utc)
    result = db.execute(
        update(GitHubOAuthState)
        .where(
            GitHubOAuthState.nonce == nonce,
            GitHubOAuthState.user_id == user_id,
            GitHubOAuthState.expires_at > now,
            GitHubOAuthState.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )
    if result.rowcount != 1:
        db.rollback()
        return False
    db.commit()
    return True


@router.get("/connect", dependencies=[Depends(rate_limit_auth_endpoint("github_connect", 20, 60))])
def connect(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not settings.github_client_id:
        raise HTTPException(503, "GitHub OAuth is not configured")
    nonce = secrets.token_urlsafe(24)
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=10)
    # Remove expired one-time state records during normal OAuth initiation.
    db.execute(delete(GitHubOAuthState).where(GitHubOAuthState.expires_at <= now))
    db.add(GitHubOAuthState(nonce=nonce, user_id=user.id, expires_at=expires_at))
    db.commit()
    state = serializer().dumps({"user_id": user.id, "nonce": nonce})
    params = {"client_id": settings.github_client_id, "redirect_uri": settings.github_callback_url, "scope": "read:user user:email", "state": state}
    return {"authorization_url": "https://github.com/login/oauth/authorize?" + urlencode(params)}

@router.get("/callback", dependencies=[Depends(rate_limit_auth_endpoint("github_callback", 20, 60))])
def callback(code: str = Query(...), state: str = Query(...), db: Session = Depends(get_db)):
    try:
        payload = serializer().loads(state, max_age=600)
    except (BadSignature, SignatureExpired):
        raise HTTPException(400, "Invalid or expired OAuth state")
    if not isinstance(payload, dict) or not isinstance(payload.get("user_id"), str) or not isinstance(payload.get("nonce"), str):
        raise HTTPException(400, "Invalid or expired OAuth state")
    if not consume_oauth_state(db, payload["nonce"], payload["user_id"]):
        raise HTTPException(400, "Invalid, expired, or already used OAuth state")
    user = db.get(User, payload["user_id"])
    if not user or not user.is_active:
        raise HTTPException(400, "Initiating account is unavailable")
    try:
        response = httpx.post("https://github.com/login/oauth/access_token", data={"client_id": settings.github_client_id, "client_secret": settings.github_client_secret, "code": code, "redirect_uri": settings.github_callback_url}, headers={"Accept": "application/json"}, timeout=15)
        response.raise_for_status()
        token_data = response.json()
        token = token_data.get("access_token")
        if not token:
            raise HTTPException(400, "GitHub did not return an access token")
        gh_response = httpx.get(f"{API}/user", headers=headers(token), timeout=15)
        gh_response.raise_for_status()
        gh_user = gh_response.json()
    except httpx.HTTPError:
        raise HTTPException(502, "GitHub OAuth exchange failed")
    encrypted = cipher().encrypt(token.encode()).decode()
    record = db.scalar(select(GitHubConnection).where(GitHubConnection.user_id == user.id))
    if record:
        record.github_user_id, record.github_login = str(gh_user["id"]), gh_user["login"]
        record.encrypted_access_token, record.scopes = encrypted, token_data.get("scope", "")
        record.connected_at = datetime.now(timezone.utc)
    else:
        db.add(GitHubConnection(user_id=user.id, github_user_id=str(gh_user["id"]), github_login=gh_user["login"], encrypted_access_token=encrypted, scopes=token_data.get("scope", "")))
    db.commit()
    return RedirectResponse(f"{settings.frontend_url}/settings/integrations?github=connected", status_code=303)

@router.get("/status")
def status(user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.scalar(select(GitHubConnection).where(GitHubConnection.user_id == user.id))
    return {
        "connected": bool(row),
        "login": row.github_login if row else None,
        "connected_at": row.connected_at if row else None,
        "last_synced_at": row.last_synced_at if row else None,
        "last_attempted_at": row.last_attempted_at if row else None,
        "last_sync_error": row.last_sync_error if row else None,
    }

def access_token(row):
    try:
        return cipher().decrypt(row.encrypted_access_token.encode()).decode()
    except InvalidToken:
        raise HTTPException(500, "Stored GitHub credential cannot be decrypted")

def validate_sync_repository_payload(items):
    """Reject malformed or duplicate GitHub records before changing local data."""
    if not isinstance(items, list):
        raise HTTPException(502, "GitHub returned an invalid repository list.")

    seen_ids = set()
    for item in items:
        if not isinstance(item, dict):
            raise HTTPException(502, "GitHub returned an invalid repository record.")
        repo_id = item.get("id")
        if isinstance(repo_id, bool) or not isinstance(repo_id, int) or repo_id <= 0:
            raise HTTPException(502, "GitHub returned a repository with an invalid ID.")
        if repo_id in seen_ids:
            raise HTTPException(502, "GitHub returned duplicate repository records.")
        seen_ids.add(repo_id)
        for field in ("name", "full_name", "html_url"):
            value = item.get(field)
            if not isinstance(value, str) or not value.strip():
                raise HTTPException(502, "GitHub returned incomplete repository metadata.")
        if not item["html_url"].startswith("https://github.com/"):
            raise HTTPException(502, "GitHub returned an invalid repository URL.")
        for field in ("stargazers_count", "forks_count"):
            value = item.get(field, 0)
            if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                raise HTTPException(502, "GitHub returned invalid repository statistics.")
        language = item.get("language")
        if language is not None and not isinstance(language, str):
            raise HTTPException(502, "GitHub returned invalid repository language metadata.")
    return items


def record_sync_failure(db: Session, connection_id: str, message: str) -> None:
    """Persist a bounded diagnostic without changing the last successful sync time."""
    try:
        db.rollback()
        row = db.get(GitHubConnection, connection_id)
        if row:
            row.last_attempted_at = datetime.now(timezone.utc)
            row.last_sync_error = message[:500]
            db.commit()
    except SQLAlchemyError:
        db.rollback()


def apply_repository_sync(db: Session, user: User, connection: GitHubConnection, items: list[dict]) -> dict:
    """Apply validated repository metadata and report actual row changes."""
    created = updated = unchanged = 0
    now = datetime.now(timezone.utc)
    for item in items:
        row = db.scalar(select(Repository).where(Repository.user_id == user.id, Repository.github_repo_id == str(item["id"])))
        fields = {"name": item["name"], "full_name": item["full_name"], "description": item.get("description"), "html_url": item["html_url"], "default_branch": item.get("default_branch", "main"), "is_private": bool(item.get("private", False)), "stars": item.get("stargazers_count", 0), "forks": item.get("forks_count", 0), "language": item.get("language")}
        if row:
            changed = any(getattr(row, key) != value for key, value in fields.items())
            if changed:
                for key, value in fields.items():
                    setattr(row, key, value)
                row.updated_at = now
                updated += 1
            else:
                unchanged += 1
        else:
            db.add(Repository(user_id=user.id, github_repo_id=str(item["id"]), created_at=now, updated_at=now, **fields))
            created += 1
    connection.last_synced_at = now
    connection.last_attempted_at = now
    connection.last_sync_error = None
    commit_repository_changes(db)
    return {"synced": len(items), "created": created, "updated": updated, "unchanged": unchanged}



@router.post("/repositories/sync", dependencies=[Depends(rate_limit_auth_endpoint("github_sync", 10, 60))])
def sync_repositories(user: User = Depends(current_user), db: Session = Depends(get_db)):
    connection = db.scalar(select(GitHubConnection).where(GitHubConnection.user_id == user.id))
    if not connection:
        raise HTTPException(409, "Connect GitHub first")
    all_repos, page, token = [], 1, access_token(connection)
    connection_id = connection.id
    connection.last_attempted_at = datetime.now(timezone.utc)
    connection.last_sync_error = None
    db.commit()
    try:
        while page <= 10:
            response = httpx.get(f"{API}/users/{connection.github_login}/repos", params={"type": "public", "sort": "updated", "per_page": 100, "page": page}, headers=headers(token), timeout=20)
            if response.status_code == 401:
                raise HTTPException(401, "GitHub authorization revoked; reconnect GitHub")
            raise_for_github_rate_limit(response)
            response.raise_for_status()
            batch = response.json()
            if not isinstance(batch, list):
                raise HTTPException(502, "GitHub returned an invalid repository page.")
            all_repos.extend(batch)
            if len(batch) < 100:
                break
            page += 1
        if page > 10 and len(batch) == 100:
            raise HTTPException(
                422,
                "Repository synchronization reached its 1,000-repository safety limit. Narrow the GitHub account or use a smaller import.",
            )
    except HTTPException as exc:
        record_sync_failure(db, connection_id, str(exc.detail))
        raise
    except httpx.HTTPError:
        message = "GitHub repository synchronization failed"
        record_sync_failure(db, connection_id, message)
        raise HTTPException(502, message)
    except ValueError:
        message = "GitHub returned an unreadable repository response."
        record_sync_failure(db, connection_id, message)
        raise HTTPException(502, message)
    try:
        all_repos = validate_sync_repository_payload(all_repos)
        return apply_repository_sync(db, user, connection, all_repos)
    except HTTPException as exc:
        record_sync_failure(db, connection_id, str(exc.detail))
        raise

@router.get("/repositories")
def repositories(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Repository).where(Repository.user_id == user.id).order_by(Repository.updated_at.desc())).all()
    return [{"id": r.id, "github_repo_id": r.github_repo_id, "name": r.name, "full_name": r.full_name, "description": r.description, "html_url": r.html_url, "default_branch": r.default_branch, "language": r.language, "stars": r.stars, "forks": r.forks, "updated_at": r.updated_at} for r in rows]

@router.delete("/disconnect", status_code=204)
def disconnect(user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.scalar(select(GitHubConnection).where(GitHubConnection.user_id == user.id))
    if row:
        db.delete(row)
        db.execute(Repository.__table__.delete().where(Repository.user_id == user.id))
        db.commit()


def _installation_repositories(token: str) -> list[dict]:
    """Return repositories visible to the configured GitHub App installation."""
    repositories: list[dict] = []
    try:
        with httpx.Client(timeout=20) as client:
            for page in range(1, 11):
                response = client.get(
                    f"{API}/installation/repositories",
                    params={"per_page": 100, "page": page},
                    headers=headers(token),
                )
                raise_for_github_rate_limit(response)
                if response.status_code in (401, 403, 404):
                    raise HTTPException(
                        502,
                        "GitHub App token is invalid or lacks installation repository access.",
                    )
                response.raise_for_status()
                payload = response.json()
                if not isinstance(payload, dict):
                    raise HTTPException(502, "GitHub returned an invalid installation response.")
                batch = payload.get("repositories", [])
                if not isinstance(batch, list):
                    raise HTTPException(502, "GitHub returned an invalid repository list.")
                repositories.extend(batch)
                if len(batch) < 100:
                    break
                if page == 10:
                    raise HTTPException(
                        422,
                        "GitHub App repository discovery reached its 1,000-repository safety limit. Reduce the installation scope before importing.",
                    )
    except HTTPException:
        raise
    except httpx.HTTPError:
        raise HTTPException(502, "Could not verify repositories with the GitHub App installation.")
    return repositories


def _public_selected_repositories(available: list[dict], requested_ids: list[int]) -> list[dict]:
    """Only allow selected numeric IDs returned by the installation endpoint and marked public."""
    if not requested_ids or len(requested_ids) > 100:
        raise HTTPException(422, "Select between 1 and 100 repositories per import.")
    if any(not isinstance(repo_id, int) or isinstance(repo_id, bool) or repo_id <= 0 for repo_id in requested_ids):
        raise HTTPException(422, "Repository IDs must be positive integers.")
    if len(set(requested_ids)) != len(requested_ids):
        raise HTTPException(422, "Duplicate repository IDs are not allowed.")
    by_id = {
        item.get("id"): item
        for item in available
        if item.get("private") is False and isinstance(item.get("id"), int)
    }
    missing = [repo_id for repo_id in requested_ids if repo_id not in by_id]
    if missing:
        raise HTTPException(404, "One or more selected public repositories are not available to this GitHub App installation.")
    return [by_id[repo_id] for repo_id in requested_ids]



def repository_access_token(connection, repository):
    """Use a linked user's OAuth token, or anonymous GitHub access for public repos."""
    if connection:
        return access_token(connection)
    if repository.is_private:
        raise HTTPException(409, "Connect a GitHub account to access this private repository.")
    return ""


@router.post("/app-import", dependencies=[Depends(rate_limit_auth_endpoint("github_app_import", 10, 60))])
def import_app_repositories(
    repository_ids: list[int] = Body(..., embed=True),
    app_token: str | None = Header(default=None, alias="X-GitHub-App-Token"),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Import selected public repositories from the Vercel Connect GitHub App installation."""
    if not app_token or len(app_token) > 4096:
        raise HTTPException(401, "A verified GitHub App installation token is required.")
    available = _installation_repositories(app_token)
    selected = _public_selected_repositories(available, repository_ids)

    imported = 0
    updated = 0
    now = datetime.now(timezone.utc)
    for item in selected:
        github_repo_id = str(item["id"])
        row = db.scalar(
            select(Repository).where(
                Repository.user_id == user.id,
                Repository.github_repo_id == github_repo_id,
            )
        )
        fields = {
            "name": item["name"],
            "full_name": item["full_name"],
            "description": item.get("description"),
            "html_url": item["html_url"],
            "default_branch": item.get("default_branch") or "main",
            "is_private": False,
            "stars": int(item.get("stargazers_count") or 0),
            "forks": int(item.get("forks_count") or 0),
            "language": item.get("language"),
        }
        if row:
            for key, value in fields.items():
                setattr(row, key, value)
            row.updated_at = now
            updated += 1
        else:
            db.add(
                Repository(
                    user_id=user.id,
                    github_repo_id=github_repo_id,
                    created_at=now,
                    updated_at=now,
                    **fields,
                )
            )
            imported += 1

    commit_repository_changes(db)
    return {
        "imported": imported,
        "updated": updated,
        "total_selected": len(selected),
        "repositories": [
            {
                "github_repo_id": str(item["id"]),
                "full_name": item["full_name"],
                "html_url": item["html_url"],
            }
            for item in selected
        ],
    }
