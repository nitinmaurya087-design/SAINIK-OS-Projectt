# SAINIK OS — Optional PostgreSQL / PostGIS & Alembic Setup

SQLite (`sqlite:///./sainik_os.db`) remains the zero-config default. For production-like scaling, PostgreSQL + PostGIS is optionally supported:

1. **Start PostGIS via Docker Compose profile**:
   ```bash
   docker compose --profile postgres up -d postgres
   ```
2. **Configure `DATABASE_URL`**:
   ```bash
   export DATABASE_URL="postgresql+psycopg://sainik:sainik_local_dev@127.0.0.1:5432/sainik_os"
   ```
3. **Run Alembic** (config in `backend/alembic.ini` and `backend/alembic/env.py`):
   ```bash
   cd backend
   alembic revision --autogenerate -m "sync schema"
   alembic upgrade head
   ```
   (Install `alembic` and `psycopg[binary]` when using PostgreSQL; they are omitted from the minimal SQLite dev `requirements.txt` to keep local setup fast.)
