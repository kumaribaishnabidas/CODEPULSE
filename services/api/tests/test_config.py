import pytest
from cryptography.fernet import Fernet
from pydantic import ValidationError

from app.config import Settings


def production_settings(**overrides):
    values = {
        "app_env": "production",
        "app_secret_key": "a" * 40,
        "jwt_secret_key": "b" * 40,
        "database_url": "postgresql+psycopg://user:pass@db.example.com/codepulse",
        "cors_origins": "https://app.example.com",
        "frontend_url": "https://app.example.com",
    }
    values.update(overrides)
    return Settings(_env_file=None, **values)


def test_development_defaults_remain_available():
    settings = Settings(_env_file=None)

    assert settings.app_env == "development"
    assert settings.cors_origin_list == ["http://localhost:3000"]


def test_production_configuration_accepts_strong_separate_secrets():
    settings = production_settings()

    assert settings.app_env == "production"
    assert settings.cors_origin_list == ["https://app.example.com"]


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("app_secret_key", "dev-only-change-me"),
        ("app_secret_key", "short"),
        ("jwt_secret_key", "dev-only-change-me-too"),
        ("jwt_secret_key", "short"),
    ],
)
def test_production_rejects_weak_or_default_secrets(field, value):
    with pytest.raises(ValidationError, match="SECRET_KEY"):
        production_settings(**{field: value})


def test_production_requires_distinct_application_and_jwt_secrets():
    with pytest.raises(ValidationError, match="must be different"):
        production_settings(jwt_secret_key="a" * 40)


def test_production_rejects_sqlite_database():
    with pytest.raises(ValidationError, match="not SQLite"):
        production_settings(database_url="sqlite:///./codepulse.db")


def test_production_rejects_wildcard_cors():
    with pytest.raises(ValidationError, match="cannot include"):
        production_settings(cors_origins="*")


def test_production_requires_https_frontend_url():
    with pytest.raises(ValidationError, match="FRONTEND_URL"):
        production_settings(frontend_url="http://app.example.com")


def test_github_oauth_credentials_must_be_configured_together():
    with pytest.raises(ValidationError, match="configured together"):
        Settings(_env_file=None, github_client_id="client-id")


def test_github_oauth_requires_valid_fernet_key():
    with pytest.raises(ValidationError, match="valid Fernet key"):
        Settings(
            _env_file=None,
            github_client_id="client-id",
            github_client_secret="client-secret",
            token_encryption_key="not-a-fernet-key",
        )


def test_github_oauth_requires_encryption_key():
    with pytest.raises(ValidationError, match="TOKEN_ENCRYPTION_KEY"):
        Settings(
            _env_file=None,
            github_client_id="client-id",
            github_client_secret="client-secret",
        )


def test_github_oauth_accepts_valid_fernet_key():
    key = Fernet.generate_key().decode()
    settings = Settings(
        _env_file=None,
        github_client_id="client-id",
        github_client_secret="client-secret",
        token_encryption_key=key,
    )

    assert settings.token_encryption_key == key

@pytest.mark.parametrize(
    "origin",
    [
        "http://app.example.com",
        "https:app.example.com",
        "https://app.example.com/path",
        "https://user:pass@app.example.com",
    ],
)
def test_production_rejects_non_origin_or_insecure_cors_values(origin):
    with pytest.raises(ValidationError, match="CORS origin"):
        production_settings(cors_origins=origin)


def test_production_requires_valid_https_github_callback_when_oauth_enabled():
    with pytest.raises(ValidationError, match="GITHUB_CALLBACK_URL"):
        production_settings(
            github_client_id="client-id",
            github_client_secret="client-secret",
            token_encryption_key=Fernet.generate_key().decode(),
            github_callback_url="http://api.example.com/callback",
        )
