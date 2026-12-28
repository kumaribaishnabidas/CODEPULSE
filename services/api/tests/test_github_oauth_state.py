from datetime import datetime, timedelta, timezone

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.github_integration import consume_oauth_state
from app.models import GitHubOAuthState, User


def make_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    return engine, sessionmaker(bind=engine, autoflush=False, autocommit=False)()


def add_user(db):
    user = User(
        id="oauth-test-user",
        email="oauth-test@example.com",
        full_name="OAuth Test",
        password_hash="not-used",
        is_active=True,
    )
    db.add(user)
    db.commit()
    return user


def test_oauth_state_can_be_consumed_only_once():
    engine, db = make_session()
    try:
        user = add_user(db)
        db.add(
            GitHubOAuthState(
                nonce="single-use-nonce",
                user_id=user.id,
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=5),
            )
        )
        db.commit()

        assert consume_oauth_state(db, "single-use-nonce", user.id) is True
        assert consume_oauth_state(db, "single-use-nonce", user.id) is False
        state = db.get(GitHubOAuthState, "single-use-nonce")
        assert state.consumed_at is not None
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


def test_oauth_state_rejects_expired_nonce():
    engine, db = make_session()
    try:
        user = add_user(db)
        db.add(
            GitHubOAuthState(
                nonce="expired-nonce",
                user_id=user.id,
                expires_at=datetime.now(timezone.utc) - timedelta(seconds=1),
            )
        )
        db.commit()

        assert consume_oauth_state(db, "expired-nonce", user.id) is False
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


def test_oauth_state_is_bound_to_initiating_user():
    engine, db = make_session()
    try:
        user = add_user(db)
        db.add(
            GitHubOAuthState(
                nonce="user-bound-nonce",
                user_id=user.id,
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=5),
            )
        )
        db.commit()

        assert consume_oauth_state(db, "user-bound-nonce", "another-user") is False
        assert consume_oauth_state(db, "user-bound-nonce", user.id) is True
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
