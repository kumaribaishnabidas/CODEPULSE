import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from .config import settings
from .database import get_db
from .models import AuthSession, User
from .schemas import LoginIn, ProfileUpdateIn, RefreshIn, RegisterIn, TokenOut, UserOut
from .security import create_token, decode_token, hash_password, verify_password
from .rate_limit import rate_limit_auth_endpoint

router = APIRouter(prefix="/api/v1/auth", tags=["authentication"])
bearer = HTTPBearer(auto_error=False)

def issue_tokens(user: User, db: Session) -> TokenOut:
    jti = str(uuid.uuid4())
    refresh_expiry = timedelta(days=settings.refresh_token_days)
    refresh = create_token(user.id, "refresh", refresh_expiry, jti)
    db.add(AuthSession(user_id=user.id, refresh_jti=jti, expires_at=datetime.now(timezone.utc) + refresh_expiry))
    db.commit()
    access = create_token(user.id, "access", timedelta(minutes=settings.access_token_minutes))
    return TokenOut(access_token=access, refresh_token=refresh, user=UserOut.model_validate(user))

def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User:
    if not credentials:
        raise HTTPException(status_code=401, detail="Authentication required")
    try:
        payload = decode_token(credentials.credentials)
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid or expired access token")
    if payload.get("type") != "access":
        raise HTTPException(status_code=401, detail="Access token required")
    user = db.get(User, payload.get("sub"))
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User is unavailable")
    return user

@router.post("/register", response_model=TokenOut, status_code=201, dependencies=[Depends(rate_limit_auth_endpoint("register", 5, 3600))])
def register(data: RegisterIn, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(email=email, full_name=data.full_name.strip(), password_hash=hash_password(data.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return issue_tokens(user, db)

@router.post("/login", response_model=TokenOut, dependencies=[Depends(rate_limit_auth_endpoint("login", 10, 900))])
def login(data: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is disabled")
    return issue_tokens(user, db)

@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user

@router.patch("/me", response_model=UserOut)
def update_me(data: ProfileUpdateIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    user.full_name = data.full_name
    db.commit()
    db.refresh(user)
    return user

@router.post("/refresh", response_model=TokenOut, dependencies=[Depends(rate_limit_auth_endpoint("refresh", 30, 60))])
def refresh(data: RefreshIn, db: Session = Depends(get_db)):
    try:
        payload = decode_token(data.refresh_token)
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")
    if payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Refresh token required")
    session = db.scalar(select(AuthSession).where(AuthSession.refresh_jti == payload.get("jti")))
    if not session or session.user_id != payload.get("sub"):
        raise HTTPException(status_code=401, detail="Refresh session is no longer valid")
    expiry = session.expires_at
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    now = datetime.now(timezone.utc)
    if session.revoked or expiry <= now:
        raise HTTPException(status_code=401, detail="Refresh session is no longer valid")
    user = db.get(User, session.user_id)
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User is unavailable")

    # Conditional update makes rotation single-use even when two requests race.
    rotation = db.execute(
        update(AuthSession)
        .where(
            AuthSession.id == session.id,
            AuthSession.revoked.is_(False),
        )
        .values(revoked=True)
    )
    if rotation.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=401, detail="Refresh session is no longer valid")
    db.commit()
    return issue_tokens(user, db)

@router.post("/logout-all", status_code=204)
def logout_all(db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Revoke every refresh session belonging to the authenticated user."""
    db.execute(
        update(AuthSession)
        .where(
            AuthSession.user_id == user.id,
            AuthSession.revoked.is_(False),
        )
        .values(revoked=True)
    )
    db.commit()
    return None


@router.post("/logout", status_code=204)
def logout(data: RefreshIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    try:
        payload = decode_token(data.refresh_token)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid refresh token")
    if payload.get("sub") != user.id or payload.get("type") != "refresh":
        raise HTTPException(status_code=400, detail="Refresh token does not belong to this user")
    session = db.scalar(select(AuthSession).where(AuthSession.refresh_jti == payload.get("jti")))
    if session:
        session.revoked = True
        db.commit()
    return None
