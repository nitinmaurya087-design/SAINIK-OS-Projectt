import pytest
from fastapi.testclient import TestClient


def _login(client: TestClient, username: str, password: str) -> str:
    resp = client.post("/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200
    return resp.json()["access_token"]


def test_health(client: TestClient):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_invalid_login_rejected(client: TestClient):
    resp = client.post("/auth/login", json={"username": "commander", "password": "wrong-password"})
    assert resp.status_code == 401


def test_seeded_20_assets_and_dashboard_summary(client: TestClient):
    token = _login(client, "commander", "Commander@123")
    headers = {"Authorization": f"Bearer {token}"}

    assets_resp = client.get("/assets", headers=headers)
    assert assets_resp.status_code == 200
    assets = assets_resp.json()
    assert len(assets) == 20

    summary_resp = client.get("/dashboard/summary", headers=headers)
    assert summary_resp.status_code == 200
    summary = summary_resp.json()
    assert summary["total_assets"] == 20
    assert (
        summary["operational_assets"]
        + summary["faulty_assets"]
        + summary["maintenance_assets"]
        == 20
    )
    assert summary["readiness_percentage"] == round(
        (summary["operational_assets"] / 20) * 100, 1
    )


def test_technician_cannot_create_or_delete_asset(client: TestClient):
    tech_token = _login(client, "technician", "Tech@123")
    tech_headers = {"Authorization": f"Bearer {tech_token}"}

    create_resp = client.post(
        "/assets",
        headers=tech_headers,
        json={
            "code": "SNK-99",
            "name": "Unauthorized Test",
            "asset_type": "Command Jeep",
            "status": "operational",
            "unit_name": "HQ Guard",
            "latitude": 26.91,
            "longitude": 70.91,
        },
    )
    assert create_resp.status_code == 403

    del_resp = client.delete("/assets/1", headers=tech_headers)
    assert del_resp.status_code == 403


def test_technician_submits_fault_and_commander_resolves(client: TestClient):
    cmd_token = _login(client, "commander", "Commander@123")
    tech_token = _login(client, "technician", "Tech@123")
    cmd_headers = {"Authorization": f"Bearer {cmd_token}"}
    tech_headers = {"Authorization": f"Bearer {tech_token}"}

    # Find an operational asset
    assets = client.get("/assets?status=operational", headers=tech_headers).json()
    target = assets[0]
    before_summary = client.get("/dashboard/summary", headers=cmd_headers).json()

    fault_resp = client.post(
        "/faults",
        headers=tech_headers,
        json={
            "asset_id": target["id"],
            "title": "Coolant Leak Detected",
            "description": "Minor radiator drip observed during field inspection.",
            "severity": "high",
        },
    )
    assert fault_resp.status_code == 201
    fault = fault_resp.json()
    assert fault["status"] == "open"
    assert fault["asset_id"] == target["id"]

    # Operational count should drop by 1 and open faults increase by 1
    after_summary = client.get("/dashboard/summary", headers=cmd_headers).json()
    assert after_summary["operational_assets"] == before_summary["operational_assets"] - 1
    assert after_summary["open_faults"] == before_summary["open_faults"] + 1

    # Technician cannot update fault status (commander only)
    unauth_patch = client.patch(
        f"/faults/{fault['id']}",
        headers=tech_headers,
        json={"status": "resolved"},
    )
    assert unauth_patch.status_code == 403

    # Commander resolves fault -> asset returns to operational
    resolve_resp = client.patch(
        f"/faults/{fault['id']}",
        headers=cmd_headers,
        json={"status": "resolved"},
    )
    assert resolve_resp.status_code == 200
    assert resolve_resp.json()["status"] == "resolved"

    restored_summary = client.get("/dashboard/summary", headers=cmd_headers).json()
    assert restored_summary["operational_assets"] == before_summary["operational_assets"]


def test_commander_asset_crud_and_position_update(client: TestClient):
    cmd_token = _login(client, "commander", "Commander@123")
    headers = {"Authorization": f"Bearer {cmd_token}"}

    created = client.post(
        "/assets",
        headers=headers,
        json={
            "code": "SNK-21",
            "name": "Tejas Scout-01",
            "asset_type": "Recon Drone",
            "status": "operational",
            "unit_name": "Recon Wing",
            "latitude": 26.95,
            "longitude": 70.95,
            "heading": 45.0,
            "speed_kmh": 55.0,
        },
    )
    assert created.status_code == 201
    asset_id = created.json()["id"]

    pos = client.post(
        f"/assets/{asset_id}/position",
        headers=headers,
        json={"latitude": 26.952, "longitude": 70.953, "heading": 90.0, "speed_kmh": 60.0},
    )
    assert pos.status_code == 200
    assert pos.json()["latitude"] == 26.952

    deleted = client.delete(f"/assets/{asset_id}", headers=headers)
    assert deleted.status_code == 204
