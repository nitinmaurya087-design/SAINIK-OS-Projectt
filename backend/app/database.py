from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

from app.config import settings

connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def ensure_schema_upgrades() -> None:
    """Create new tables and apply backward-compatible column upgrades safely."""
    Base.metadata.create_all(bind=engine)
    if settings.DATABASE_URL.startswith("sqlite"):
        with engine.begin() as conn:
            cols = {row[1] for row in conn.execute(text("PRAGMA table_info(assets)")).fetchall()}
            if "version" not in cols:
                conn.execute(text("ALTER TABLE assets ADD COLUMN version INTEGER NOT NULL DEFAULT 1"))
            u_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()}
            if "unit_name" not in u_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN unit_name VARCHAR(64) NOT NULL DEFAULT 'Alpha Squadron'"))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
