import os
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_DEFAULT_SECRET_KEY = "sainik-os-dev-secret-key-change-in-production"
INSECURE_SECRET_KEYS = {
    DEV_DEFAULT_SECRET_KEY,
    "change-this-to-a-long-random-secret-in-production",
    "changeme",
    "secret",
    "dev-secret",
}
MIN_PRODUCTION_SECRET_LENGTH = 32


class Settings(BaseSettings):
    APP_NAME: str = "SAINIK OS API"
    ENVIRONMENT: str = "development"
    DATABASE_URL: str = "sqlite:///./sainik_os.db"
    SECRET_KEY: str = DEV_DEFAULT_SECRET_KEY
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
    CORS_ORIGIN_REGEX: str = r"https://sainik-os-frontend(-[a-z0-9-]+)?\.vercel\.app"
    UPLOAD_DIR: str = "./uploads"
    LOGIN_RATE_LIMIT_PER_MIN: int = 30
    INITIAL_SETUP_SECRET: str = ""
    PRIVACY_STRICT_UNIT_SCOPE: bool = False
    TRACCAR_ENABLED: bool = False
    TRACCAR_URL: str = ""
    READINESS_GREEN_THRESHOLD: int = 75
    READINESS_YELLOW_THRESHOLD: int = 50
    GEOTWIN_API_URL: str = ""
    GEOTWIN_ML_ENABLED: bool = False
    GEOTWIN_MYSQL_URL: str = ""
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = ""
    SMTP_USE_TLS: bool = True
    SMTP_USE_SSL: bool = False
    CONTACT_NOTIFY_TO: str = ""

    model_config = SettingsConfigDict(env_file=".env")

    @model_validator(mode="after")
    def _validate_production_secrets(self) -> "Settings":
        validate_runtime_security(self)
        return self


def is_production_environment(cfg: Settings) -> bool:
    env = (cfg.ENVIRONMENT or "").strip().lower()
    if env in {"production", "prod"}:
        return True
    if env in {"development", "dev", "test", "testing"}:
        return False
    return os.getenv("RENDER", "").strip().lower() == "true"


def validate_runtime_security(cfg: Settings) -> None:
    """Fail safely at startup if production runs with a missing, default, or weak JWT secret."""
    if not is_production_environment(cfg):
        return
    secret = (cfg.SECRET_KEY or "").strip()
    if not secret:
        raise RuntimeError(
            "SECURITY ERROR: SECRET_KEY must be set when running in production."
        )
    if secret in INSECURE_SECRET_KEYS or len(secret) < MIN_PRODUCTION_SECRET_LENGTH:
        raise RuntimeError(
            "SECURITY ERROR: SECRET_KEY in production must be at least 32 characters and must not use a default or example value."
        )


settings = Settings()
