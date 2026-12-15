# SAINIK OS — Installation Guide

## Prerequisites
- Python 3.12+ (or 3.14)
- Node.js 20+ & npm
- Optional: Docker & Docker Compose (for containerized stack & PostGIS)

## Local Setup (macOS / Linux)
1. **Backend**:
   ```bash
   cd backend
   python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt
   .venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```
2. **Frontend**:
   ```bash
   cd frontend
   cp .env.example .env
   npm install
   npm run dev
   ```
3. **GPS Simulator**:
   ```bash
   cd backend && .venv/bin/python simulator.py --interval 2.5
   ```
4. **Docker Compose**:
   ```bash
   docker compose up -d --build
   # Stop without deleting volumes:
   docker compose down
   ```
