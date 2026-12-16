from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "SAINIK OS API"
    DATABASE_URL: str = "sqlite:///./sainik_os.db"
    SECRET_KEY: str = "sainik-os-dev-secret-key-change-in-production"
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

    class Config:
        env_file = ".env"


settings = Settings()
