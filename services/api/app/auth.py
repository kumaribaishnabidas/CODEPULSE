import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from .config import settings
from .database import get_db
from .models import AuthSession, User
from .schemas import LoginIn, ProfileUpdateIn, RefreshIn, RegisterIn, TokenOut, UserOut
from .security import create_token, decode_token, hash_password, verify_password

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

@router.post("/register", response_model=TokenOut, status_code=201)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(email=email, full_name=data.full_name.strip(), password_hash=hash_password(data.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return issue_tokens(user, db)

@router.post("/login", response_model=TokenOut)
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
    updates = data.model_dump(exclude_unset=True)
    if "full_name" in updates:
        user.full_name = updates["full_name"]
    if "email" in updates:
        email = str(updates["email"]).lower()
        existing = db.scalar(select(User).where(User.email == email, User.id != user.id))
        if existing:
            raise HTTPException(status_code=409, detail="An account with this email already exists")
        user.email = email
    try:
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    return user

@router.post("/refresh", response_model=TokenOut)
def refresh(data: RefreshIn, db: Session = Depends(get_db)):
    try:
        payload = decode_token(data.refresh_token)
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")
    if payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Refresh token required")
    session = db.scalar(select(AuthSession).where(AuthSession.refresh_jti == payload.get("jti")))
    expiry = session.expires_at if session else None
    if expiry and expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    if not session or session.revoked or expiry < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Refresh session is no longer valid")
    session.revoked = True
    user = db.get(User, session.user_id)
    db.commit()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User is unavailable")
    return issue_tokens(user, db)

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
