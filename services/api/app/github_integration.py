"""Read-only GitHub OAuth integration for public repository metadata."""
import secrets
from datetime import datetime, timezone
from urllib.parse import urlencode
import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import RedirectResponse
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from sqlalchemy import select
from sqlalchemy.orm import Session
from .auth import current_user
from .config import settings
from .database import get_db
from .models import GitHubConnection, Repository, User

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
    return {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}

@router.get("/connect")
def connect(user: User = Depends(current_user)):
    if not settings.github_client_id:
        raise HTTPException(503, "GitHub OAuth is not configured")
    state = serializer().dumps({"user_id": user.id, "nonce": secrets.token_urlsafe(24)})
    params = {"client_id": settings.github_client_id, "redirect_uri": settings.github_callback_url, "scope": "read:user user:email", "state": state}
    return {"authorization_url": "https://github.com/login/oauth/authorize?" + urlencode(params)}

@router.get("/callback")
def callback(code: str = Query(...), state: str = Query(...), db: Session = Depends(get_db)):
    try:
        payload = serializer().loads(state, max_age=600)
    except (BadSignature, SignatureExpired):
        raise HTTPException(400, "Invalid or expired OAuth state")
    user = db.get(User, payload.get("user_id"))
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
    return {"connected": bool(row), "login": row.github_login if row else None, "connected_at": row.connected_at if row else None}

def access_token(row):
    try:
        return cipher().decrypt(row.encrypted_access_token.encode()).decode()
    except InvalidToken:
        raise HTTPException(500, "Stored GitHub credential cannot be decrypted")

@router.post("/repositories/sync")
def sync_repositories(user: User = Depends(current_user), db: Session = Depends(get_db)):
    connection = db.scalar(select(GitHubConnection).where(GitHubConnection.user_id == user.id))
    if not connection:
        raise HTTPException(409, "Connect GitHub first")
    all_repos, page, token = [], 1, access_token(connection)
    try:
        while page <= 10:
            response = httpx.get(f"{API}/users/{connection.github_login}/repos", params={"type": "public", "sort": "updated", "per_page": 100, "page": page}, headers=headers(token), timeout=20)
            if response.status_code == 401:
                raise HTTPException(401, "GitHub authorization revoked; reconnect GitHub")
            response.raise_for_status()
            batch = response.json()
            all_repos.extend(batch)
            if len(batch) < 100:
                break
            page += 1
    except httpx.HTTPError:
        raise HTTPException(502, "GitHub repository synchronization failed")
    for item in all_repos:
        row = db.scalar(select(Repository).where(Repository.user_id == user.id, Repository.github_repo_id == str(item["id"])))
        fields = {"name": item["name"], "full_name": item["full_name"], "description": item.get("description"), "html_url": item["html_url"], "default_branch": item.get("default_branch", "main"), "is_private": bool(item.get("private", False)), "stars": item.get("stargazers_count", 0), "forks": item.get("forks_count", 0), "language": item.get("language")}
        if row:
            for key, value in fields.items(): setattr(row, key, value)
            row.updated_at = datetime.now(timezone.utc)
        else:
            db.add(Repository(user_id=user.id, github_repo_id=str(item["id"]), **fields))
    connection.last_synced_at = datetime.now(timezone.utc)
    db.commit()
    return {"synced": len(all_repos)}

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
