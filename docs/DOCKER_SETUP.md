# SAINIK OS — Docker Setup

## Services (`docker-compose.yml`)

- `backend`: Python 3.12-slim + FastAPI + Uvicorn on port `8000`, persisting SQLite to named volume `sainik_db_data:/data/sainik_os.db`.
- `frontend`: Multi-stage Node 20 build + Nginx serving SPA on port `4173` and proxying `/api/*` to `http://backend:8000/*`.
- `simulator` (optional profile `simulator`): Runs `simulator.py` against `http://backend:8000`.

## Commands

```bash
# Start backend + frontend
docker compose up -d --build

# Optionally start GPS simulator
docker compose --profile simulator up -d

# Check status and logs
docker compose ps
docker compose logs -f backend

# Stop containers (preserves SQLite volume)
docker compose down
```

Open `http://127.0.0.1:4173` in your browser.
