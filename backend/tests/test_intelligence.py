from pathlib import Path
from ml.generate_data import generate_synthetic_dataset


_TOKEN_CACHE: dict[str, str] = {}


def _login(client, username: str, password: str) -> str:
    if username not in _TOKEN_CACHE:
        resp = client.post("/auth/login", json={"username": username, "password": password})
        assert resp.status_code == 200
        _TOKEN_CACHE[username] = resp.json()["access_token"]
    return _TOKEN_CACHE[username]


def test_synthetic_dataset_has_2000_rows(tmp_path):
    csv_path = generate_synthetic_dataset(tmp_path / "demo.csv", rows=2000, seed=42)
    lines = csv_path.read_text(encoding="utf-8").strip().splitlines()
    assert len(lines) == 2001  # header + 2000 rows


def test_predictive_maintenance_risk_endpoints(client):
    assert client.get("/assets/1/risk").status_code == 401
    assert client.get("/assets/risk/top").status_code == 401

    cmd_token = _login(client, "commander", "Commander@123")
    headers = {"Authorization": f"Bearer {cmd_token}"}

    risk_resp = client.get("/assets/1/risk", headers=headers)
    assert risk_resp.status_code == 200
    data = risk_resp.json()
    assert data["is_synthetic_demo"] is True
    assert 0.0 <= data["risk_probability"] <= 1.0
    assert data["risk_level"] in ("LOW", "MEDIUM", "HIGH")
    assert data["estimated_days_to_failure"] >= 2
    assert len(data["top_reasons"]) == 3

    assert client.get("/assets/99999/risk", headers=headers).status_code == 404

    top_resp = client.get("/assets/risk/top?limit=5", headers=headers)
    assert top_resp.status_code == 200
    top_items = top_resp.json()
    assert len(top_items) == 5
    probs = [item["risk_probability"] for item in top_items]
    assert probs == sorted(probs, reverse=True)


def test_resource_readiness_planner_rbac_and_persistence(client):
    cmd_token = _login(client, "commander", "Commander@123")
    tech_token = _login(client, "technician", "Tech@123")
    cmd_h = {"Authorization": f"Bearer {cmd_token}"}
    tech_h = {"Authorization": f"Bearer {tech_token}"}

    payload = {
        "title": "Q1 Advisory Fleet Check",
        "requirements": {"Armored Carrier": 2, "Command Jeep": 1},
        "duration_days": 7,
    }
    # Technician forbidden
    assert client.post("/readiness/plan", headers=tech_h, json=payload).status_code == 403
    assert client.get("/readiness/plans", headers=tech_h).status_code == 403

    # Invalid count
    assert (
        client.post(
            "/readiness/plan",
            headers=cmd_h,
            json={"title": "Bad", "requirements": {"Armored Carrier": 0}, "duration_days": 5},
        ).status_code
        == 422
    )

    # Commander creates plan
    res = client.post("/readiness/plan", headers=cmd_h, json=payload)
    assert res.status_code == 201
    body = res.json()
    assert body["is_advisory_only"] is True
    assert body["is_synthetic_demo"] is True
    assert body["verdict"] in ("GO", "CAUTION", "NO-GO")
    assert 0.0 <= body["readiness_score"] <= 1.0
    assert body["total_fulfilled"] <= body["total_requested"]

    # Persisted in list
    hist = client.get("/readiness/plans", headers=cmd_h)
    assert hist.status_code == 200
    assert any(p["id"] == body["id"] for p in hist.json())


def test_spare_parts_30day_forecast_and_rbac(client):
    assert client.get("/inventory/forecast").status_code == 401
    tech_token = _login(client, "technician", "Tech@123")
    cmd_token = _login(client, "commander", "Commander@123")

    # SSE stream is Commander-only
    assert (
        client.get(
            "/inventory/forecast/alerts/stream",
            headers={"Authorization": f"Bearer {tech_token}"},
        ).status_code
        == 403
    )

    fc = client.get(
        "/inventory/forecast", headers={"Authorization": f"Bearer {cmd_token}"}
    )
    assert fc.status_code == 200
    data = fc.json()
    assert data["horizon_days"] == 30
    assert data["is_synthetic_demo"] is True
    assert len(data["items"]) >= 1
    first = data["items"][0]
    assert "expected_30d_demand" in first
    assert "shortfall" in first
    assert "recommended_reorder_qty" in first


def test_ai_maintenance_assistant_rag_and_fallback(client):
    token = _login(client, "technician", "Tech@123")
    headers = {"Authorization": f"Bearer {token}"}

    # Supported Hindi/Hinglish + English manual query
    r1 = client.post(
        "/assistant/query",
        headers=headers,
        json={"question": "Engine garam hona coolant overheat procedure"},
    )
    assert r1.status_code == 200
    b1 = r1.json()
    assert b1["supported"] is True
    assert len(b1["citations"]) >= 1

    # Unsupported query fallback
    r2 = client.post(
        "/assistant/query",
        headers=headers,
        json={"question": "quantum rocket launch recipe xyz123"},
    )
    assert r2.status_code == 200
    b2 = r2.json()
    assert b2["supported"] is False
    assert b2["citations"] == []

    # Devanagari Hindi manual query
    r3 = client.post(
        "/assistant/query",
        headers=headers,
        json={"question": "इंजन गर्म होना कूलेंट"},
    )
    assert r3.status_code == 200
    b3 = r3.json()
    assert b3["supported"] is True
    assert len(b3["citations"]) >= 1

    # Rate limit enforcement (20/min)
    from app.intelligence import assistant as assistant_mod

    assistant_mod._ASSISTANT_RATE.clear()
    for _ in range(assistant_mod.ASSISTANT_LIMIT_PER_MIN):
        ok_resp = client.post(
            "/assistant/query",
            headers=headers,
            json={"question": "cooling overheat"},
        )
        assert ok_resp.status_code == 200
    limited = client.post(
        "/assistant/query",
        headers=headers,
        json={"question": "cooling overheat"},
    )
    assert limited.status_code == 429
    assistant_mod._ASSISTANT_RATE.clear()


def test_photo_fault_suggestion_requires_approval(client):
    token = _login(client, "technician", "Tech@123")
    headers = {"Authorization": f"Bearer {token}"}

    # Valid image
    res = client.post(
        "/faults/suggest-from-photo",
        headers=headers,
        files={"file": ("engine_leak.png", b"\x89PNG\r\n\x1a\n" + b"0" * 64, "image/png")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["requires_technician_approval"] is True
    assert data["auto_submitted"] is False
    assert data["suggested_severity"] == "high"

    # Unsupported file type rejected
    bad = client.post(
        "/faults/suggest-from-photo",
        headers=headers,
        files={"file": ("bad.txt", b"hello", "text/plain")},
    )
    assert bad.status_code == 415


def test_anomaly_detection_and_what_if_simulation(client):
    cmd_token = _login(client, "commander", "Commander@123")
    tech_token = _login(client, "technician", "Tech@123")
    cmd_h = {"Authorization": f"Bearer {cmd_token}"}
    tech_h = {"Authorization": f"Bearer {tech_token}"}

    assert client.post("/telemetry/anomalies/scan", headers=tech_h).status_code == 403
    scan = client.post("/telemetry/anomalies/scan", headers=cmd_h)
    assert scan.status_code == 200
    assert scan.json()["total_assets"] >= 20

    # What-if simulation must not mutate DB
    before_assets = client.get("/assets", headers=cmd_h).json()
    op_ids = [a["id"] for a in before_assets if a["status"] == "operational"][:2]
    sim = client.post(
        "/readiness/simulate",
        headers=cmd_h,
        json={"unavailable_asset_ids": op_ids},
    )
    assert sim.status_code == 200
    sdata = sim.json()
    assert sdata["mutated_database"] is False
    assert sdata["after"]["operational_assets"] == sdata["before"]["operational_assets"] - 2
    assert sdata["delta_score"] < 0


def test_security_dashboard_and_totp_mfa(client):
    from app.intelligence.totp import _hotp
    import time

    cmd_token = _login(client, "commander", "Commander@123")
    tech_token = _login(client, "technician", "Tech@123")
    cmd_h = {"Authorization": f"Bearer {cmd_token}"}
    tech_h = {"Authorization": f"Bearer {tech_token}"}

    assert client.get("/security/overview", headers=tech_h).status_code == 403
    sec = client.get("/security/overview", headers=cmd_h)
    assert sec.status_code == 200
    sbody = sec.json()
    assert sbody["audit_chain"]["valid"] is True
    assert len(sbody["login_events"]) >= 1

    # TOTP setup -> enable -> verify login -> disable
    setup = client.post("/security/totp/setup", headers=tech_h)
    assert setup.status_code == 200
    secret = setup.json()["secret"]
    code = _hotp(secret, int(time.time() // 30))

    en = client.post("/security/totp/enable", headers=tech_h, json={"code": code})
    assert en.status_code == 200 and en.json()["totp_enabled"] is True

    # Login without code should fail 401
    no_code = client.post("/auth/login", json={"username": "technician", "password": "Tech@123"})
    assert no_code.status_code == 401

    # Login with valid code succeeds
    with_code = client.post(
        "/auth/login",
        json={"username": "technician", "password": "Tech@123", "totp_code": code},
    )
    assert with_code.status_code == 200

    # Disable TOTP so technician account remains unlocked for subsequent tests
    dis = client.post("/security/totp/disable", headers=tech_h)
    assert dis.status_code == 200 and dis.json()["totp_enabled"] is False


def test_vercel_preview_cors_preflight_allowed(client):
    preview_origin = "https://sainik-os-frontend-ksa0yqjit-nitinmaurya087-designs-projects.vercel.app"
    res = client.options(
        "/auth/login",
        headers={
            "Origin": preview_origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == preview_origin


def test_one_time_commander_setup_and_lockdown(client, monkeypatch):
    from app.config import settings

    # Unconfigured INITIAL_SETUP_SECRET -> disabled (403)
    monkeypatch.setattr(settings, "INITIAL_SETUP_SECRET", "")
    st0 = client.get("/auth/setup-status").json()
    assert st0["setup_configured"] is False
    r0 = client.post(
        "/auth/setup-commander",
        json={
            "setup_secret": "any-secret-123",
            "email": "owner@sainikos.test",
            "username": "owner_cmd",
            "full_name": "Owner Commander",
            "password": "OwnerStrongPassword@123",
        },
    )
    assert r0.status_code == 403

    # Configured secret -> wrong secret rejected (403)
    monkeypatch.setattr(settings, "INITIAL_SETUP_SECRET", "one-time-secret-999")
    r_bad = client.post(
        "/auth/setup-commander",
        json={
            "setup_secret": "wrong-secret-000",
            "email": "owner@sainikos.test",
            "username": "owner_cmd",
            "full_name": "Owner Commander",
            "password": "OwnerStrongPassword@123",
        },
    )
    assert r_bad.status_code == 403

    # Valid secret -> creates Commander once and returns JWT
    r_ok = client.post(
        "/auth/setup-commander",
        json={
            "setup_secret": "one-time-secret-999",
            "email": "owner@sainikos.test",
            "username": "owner_cmd",
            "full_name": "Owner Commander",
            "password": "OwnerStrongPassword@123",
        },
    )
    assert r_ok.status_code == 201
    assert r_ok.json()["user"]["role"] == "commander"

    # Login with newly provisioned email succeeds
    l_new = client.post(
        "/auth/login",
        json={"username": "owner@sainikos.test", "password": "OwnerStrongPassword@123"},
    )
    assert l_new.status_code == 200

    # Setup is now permanently disabled (403)
    st1 = client.get("/auth/setup-status").json()
    assert st1["custom_commander_exists"] is True
    r_again = client.post(
        "/auth/setup-commander",
        json={
            "setup_secret": "one-time-secret-999",
            "email": "second@sainikos.test",
            "username": "second_cmd",
            "full_name": "Second",
            "password": "SecondPassword@123",
        },
    )
    assert r_again.status_code == 403
