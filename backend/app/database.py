from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

from app.config import settings

def _normalize_db_url(url: str) -> str:
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+psycopg://", 1)
    if url.startswith("postgresql://") and "+psycopg" not in url:
        return url.replace("postgresql://", "postgresql+psycopg://", 1)
    return url

_DB_URL = _normalize_db_url(settings.DATABASE_URL)
_IS_SQLITE = _DB_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if _IS_SQLITE else {}

engine_kwargs = {
    "connect_args": connect_args,
    "pool_pre_ping": True,
}
if not _IS_SQLITE:
    engine_kwargs.update(
        {
            "pool_size": 5,
            "max_overflow": 10,
            "pool_recycle": 300,
        }
    )

engine = create_engine(_DB_URL, **engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def ensure_schema_upgrades() -> None:
    """Create new tables and apply backward-compatible column upgrades safely."""
    if _IS_SQLITE:
        Base.metadata.create_all(bind=engine)
    if _IS_SQLITE:
        with engine.begin() as conn:
            cols = {row[1] for row in conn.execute(text("PRAGMA table_info(assets)")).fetchall()}
            if "version" not in cols:
                conn.execute(text("ALTER TABLE assets ADD COLUMN version INTEGER NOT NULL DEFAULT 1"))
            u_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()}
            if "unit_name" not in u_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN unit_name VARCHAR(64) NOT NULL DEFAULT 'Alpha Squadron'"))
            if "totp_secret" not in u_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN totp_secret VARCHAR(64)"))
            if "totp_enabled" not in u_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN totp_enabled BOOLEAN NOT NULL DEFAULT 0"))
            inv_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(inventory_items)")).fetchall()}
            if "unit_name" not in inv_cols:
                conn.execute(text("ALTER TABLE inventory_items ADD COLUMN unit_name VARCHAR(64)"))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
