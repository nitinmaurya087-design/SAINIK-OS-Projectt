from datetime import timedelta
import time

from app.auth import create_access_token


def _login(client, username: str, password: str) -> str:
    res = client.post("/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_auth_jwt_expiry_and_malformed_sub(client):
    # Invalid credentials -> 401
    bad = client.post("/auth/login", json={"username": "commander", "password": "WrongPassword!"})
    assert bad.status_code == 401

    # Missing token -> 401
    assert client.get("/auth/me").status_code == 401
    assert client.get("/dashboard/summary").status_code == 401

    # Invalid token -> 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer invalid.jwt.token"}).status_code == 401

    # Malformed non-int sub -> 401 (never 500 ASGI error)
    malformed = create_access_token({"sub": "not-an-integer", "role": "commander"})
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {malformed}"}).status_code == 401

    # Expired token -> 401
    expired = create_access_token({"sub": "1", "role": "commander"}, expires_delta=timedelta(minutes=-5))
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401

    # Valid Commander & Technician /auth/me
    cmd_tok = _login(client, "commander", "Commander@123")
    tech_tok = _login(client, "technician", "Tech@123")
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {cmd_tok}"}).json()["role"] == "commander"
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {tech_tok}"}).json()["role"] == "technician"


def test_rbac_commander_vs_technician_matrix(client):
    cmd_tok = _login(client, "commander", "Commander@123")
    tech_tok = _login(client, "technician", "Tech@123")
    cmd_h = {"Authorization": f"Bearer {cmd_tok}"}
    tech_h = {"Authorization": f"Bearer {tech_tok}"}

    # Technician denied on all Commander-only endpoints -> 403
    assert client.post("/assets", json={
        "code": "SNK-RBAC-1",
        "name": "RBAC Unit",
        "asset_type": "Armored Carrier",
        "status": "operational",
        "unit_name": "Alpha Squadron",
        "latitude": 26.9,
        "longitude": 70.9,
    }, headers=tech_h).status_code == 403

    assert client.get("/security/overview", headers=tech_h).status_code == 403
    assert client.post("/telemetry/anomalies/scan", headers=tech_h).status_code == 403
    assert client.get("/audit/logs", headers=tech_h).status_code == 403
    assert client.post("/readiness/plan", json={"title": "Test", "requirements": {"Armored Carrier": 1}, "duration_days": 3}, headers=tech_h).status_code == 403
    assert client.get("/readiness/plans", headers=tech_h).status_code == 403
    assert client.post("/maintenance", json={"asset_id": 1, "title": "Tech Attempt"}, headers=tech_h).status_code == 403

    # Commander allowed on all Commander-only endpoints -> 200/201
    assert client.get("/security/overview", headers=cmd_h).status_code == 200
    assert client.post("/telemetry/anomalies/scan", headers=cmd_h).status_code == 200
    assert client.get("/audit/logs", headers=cmd_h).status_code == 200
    plan = client.post("/readiness/plan", json={"title": "Cmd Plan", "requirements": {"Armored Carrier": 1}, "duration_days": 5}, headers=cmd_h)
    assert plan.status_code == 201
    assert plan.json()["verdict"] in {"GO", "CAUTION", "NO-GO"}


def test_core_apis_whatif_and_risk_batch(client):
    cmd_tok = _login(client, "commander", "Commander@123")
    cmd_h = {"Authorization": f"Bearer {cmd_tok}"}

    # Assets CRUD
    created = client.post("/assets", json={
        "code": "SNK-TST-99",
        "name": "Test Recon",
        "asset_type": "Recon Drone",
        "status": "operational",
        "unit_name": "Alpha Squadron",
        "latitude": 28.61,
        "longitude": 77.20,
    }, headers=cmd_h)
    assert created.status_code == 201
    aid = created.json()["id"]

    # What-If simulation must NOT mutate database
    before_status = client.get(f"/assets/{aid}", headers=cmd_h).json()["status"]
    sim = client.post("/readiness/simulate", json={"unavailable_asset_ids": [aid]}, headers=cmd_h)
    assert sim.status_code == 200
    assert sim.json()["mutated_database"] is False
    after_status = client.get(f"/assets/{aid}", headers=cmd_h).json()["status"]
    assert before_status == after_status == "operational"

    # Risk top-5 batch query
    t0 = time.perf_counter()
    risk = client.get("/assets/risk/top?limit=5", headers=cmd_h)
    elapsed = time.perf_counter() - t0
    assert risk.status_code == 200
    assert len(risk.json()) == 5
    assert elapsed < 2.0

    # Cleanup test asset
    assert client.delete(f"/assets/{aid}", headers=cmd_h).status_code == 204


def test_production_jwt_secret_validation_and_auth_regression(client):
    import pytest
    from app.config import DEV_DEFAULT_SECRET_KEY, Settings

    # 1. Production with missing SECRET_KEY must fail safely
    with pytest.raises(RuntimeError) as missing_exc:
        Settings(ENVIRONMENT="production", SECRET_KEY="")
    assert "SECRET_KEY" in str(missing_exc.value)

    # 2. Production with default or weak SECRET_KEY must fail safely without leaking secret
    weak_secret = "too-short-secret-123"
    with pytest.raises(RuntimeError) as weak_exc:
        Settings(ENVIRONMENT="production", SECRET_KEY=weak_secret)
    assert weak_secret not in str(weak_exc.value)

    with pytest.raises(RuntimeError) as default_exc:
        Settings(ENVIRONMENT="production", SECRET_KEY=DEV_DEFAULT_SECRET_KEY)
    assert DEV_DEFAULT_SECRET_KEY not in str(default_exc.value)

    # Production with strong >= 32 char secret succeeds
    strong = Settings(
        ENVIRONMENT="production",
        SECRET_KEY="a-very-strong-production-secret-key-at-least-32-chars",
    )
    assert strong.ENVIRONMENT == "production"

    # 3. Development environment permits isolated default config
    dev_cfg = Settings(ENVIRONMENT="development")
    assert dev_cfg.SECRET_KEY == DEV_DEFAULT_SECRET_KEY

    # 4. Valid JWT authentication
    token = _login(client, "commander", "Commander@123")
    me_res = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.json()["username"] == "commander"

    # 5. Invalid JWT rejection
    bad_res = client.get("/auth/me", headers={"Authorization": "Bearer tampered.invalid.jwt"})
    assert bad_res.status_code == 401
