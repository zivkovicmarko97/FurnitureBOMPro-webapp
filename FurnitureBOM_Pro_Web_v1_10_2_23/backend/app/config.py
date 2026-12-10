from functools import lru_cache
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"
    app_origin: str = "http://localhost:8000"
    database_url: str = "postgresql+psycopg://fbp:fbp@localhost:5432/furniturebom"
    session_secret: SecretStr = Field(min_length=32)
    session_cookie: str = "fbp_session"
    csrf_cookie: str = "fbp_csrf"
    session_days: int = Field(default=14, ge=1, le=90)
    max_sync_bytes: int = Field(default=25 * 1024 * 1024, ge=1024, le=100 * 1024 * 1024)
    trusted_hosts: str = "localhost,127.0.0.1,testserver"
    microsoft_client_id: str | None = None
    microsoft_client_secret: SecretStr | None = None
    microsoft_tenant_id: str = "common"
    smtp_host: str | None = None
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    email_from: str = "FurnitureBOM Pro <noreply@example.invalid>"

    @model_validator(mode="after")
    def validate_production_settings(self):
        self.app_env = self.app_env.casefold()
        if self.app_env not in {"development", "testing", "production"}:
            raise ValueError("APP_ENV must be development, testing or production.")
        origin = urlsplit(self.app_origin)
        try:
            origin.port
        except ValueError as error:
            raise ValueError("APP_ORIGIN contains an invalid port.") from error
        if (
            origin.scheme not in {"http", "https"}
            or not origin.netloc
            or origin.username
            or origin.password
            or origin.path not in {"", "/"}
            or origin.query
            or origin.fragment
        ):
            raise ValueError("APP_ORIGIN must be an HTTP(S) origin without a path or credentials.")
        if bool(self.microsoft_client_id) != bool(self.microsoft_client_secret):
            raise ValueError("Configure both Microsoft client credentials or neither.")
        if not self.allowed_hosts:
            raise ValueError("TRUSTED_HOSTS must contain at least one host.")
        if self.session_cookie == self.csrf_cookie:
            raise ValueError("SESSION_COOKIE and CSRF_COOKIE must be different.")
        if self.app_env == "production":
            if origin.scheme != "https":
                raise ValueError("APP_ORIGIN must use HTTPS in production.")
            if not urlsplit(self.database_url).scheme.startswith("postgresql"):
                raise ValueError("DATABASE_URL must use PostgreSQL in production.")
            if not self.smtp_host or not self.smtp_username or not self.smtp_password:
                raise ValueError("SMTP settings are required in production for verification and invitations.")
            if "*" in self.allowed_hosts:
                raise ValueError("TRUSTED_HOSTS must not use a wildcard in production.")
        if bool(self.smtp_host) != bool(self.smtp_username and self.smtp_password):
            raise ValueError("Configure SMTP host, username and password together.")
        return self

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def microsoft_enabled(self) -> bool:
        return bool(self.microsoft_client_id and self.microsoft_client_secret)

    @property
    def allowed_hosts(self) -> list[str]:
        return [host.strip() for host in self.trusted_hosts.split(",") if host.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
