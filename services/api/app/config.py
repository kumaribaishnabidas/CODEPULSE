from urllib.parse import urlparse

from cryptography.fernet import Fernet, InvalidToken
from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    app_secret_key: str = "dev-only-change-me"
    database_url: str = "sqlite:///./codepulse.db"
    jwt_secret_key: str = "dev-only-change-me-too"
    access_token_minutes: int = Field(default=20, gt=0)
    refresh_token_days: int = Field(default=14, gt=0)
    cors_origins: str = "http://localhost:3000"
    frontend_url: str = "http://localhost:3000"
    github_client_id: str = ""
    github_client_secret: str = ""
    github_callback_url: str = "http://localhost:8000/api/v1/integrations/github/callback"
    token_encryption_key: str = ""
    redis_url: str = ""
    model_config = SettingsConfigDict(env_file="../../.env", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]

    @model_validator(mode="after")
    def validate_deployment_configuration(self):
        production = self.app_env.strip().lower() == "production"
        if bool(self.github_client_id) != bool(self.github_client_secret):
            raise ValueError("GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be configured together")

        if self.github_client_id:
            if not self.token_encryption_key:
                raise ValueError("TOKEN_ENCRYPTION_KEY is required when GitHub OAuth is enabled")
            try:
                Fernet(self.token_encryption_key.encode())
            except (ValueError, TypeError, InvalidToken) as exc:
                raise ValueError("TOKEN_ENCRYPTION_KEY must be a valid Fernet key") from exc

        if production:
            weak_values = {
                "dev-only-change-me",
                "dev-only-change-me-too",
                "replace-with-a-long-random-secret",
                "replace-with-a-different-long-random-secret",
            }
            if len(self.app_secret_key) < 32 or self.app_secret_key in weak_values:
                raise ValueError("APP_SECRET_KEY must be a unique secret of at least 32 characters in production")
            if len(self.jwt_secret_key) < 32 or self.jwt_secret_key in weak_values:
                raise ValueError("JWT_SECRET_KEY must be a unique secret of at least 32 characters in production")
            if self.app_secret_key == self.jwt_secret_key:
                raise ValueError("APP_SECRET_KEY and JWT_SECRET_KEY must be different")
            if self.database_url.startswith("sqlite"):
                raise ValueError("DATABASE_URL must use a production database, not SQLite")
            if not self.cors_origin_list or "*" in self.cors_origin_list:
                raise ValueError("CORS_ORIGINS must contain explicit origins and cannot include '*'")
            for origin in self.cors_origin_list:
                parsed_origin = urlparse(origin)
                if (
                    parsed_origin.scheme != "https"
                    or not parsed_origin.netloc
                    or parsed_origin.username
                    or parsed_origin.password
                    or parsed_origin.path not in ("", "/")
                    or parsed_origin.query
                    or parsed_origin.fragment
                ):
                    raise ValueError("Every production CORS origin must be a valid HTTPS origin without a path")
            for setting_name, value in (
                ("FRONTEND_URL", self.frontend_url),
                ("GITHUB_CALLBACK_URL", self.github_callback_url if self.github_client_id else ""),
            ):
                if value:
                    parsed_url = urlparse(value)
                    if parsed_url.scheme != "https" or not parsed_url.netloc or parsed_url.username or parsed_url.password:
                        raise ValueError(f"{setting_name} must be a valid HTTPS URL in production")
        return self


settings = Settings()
