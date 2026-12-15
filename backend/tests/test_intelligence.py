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
