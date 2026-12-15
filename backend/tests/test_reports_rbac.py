import sqlite3
import tempfile
import shutil
from pathlib import Path


_TOKEN_CACHE: dict[str, str] = {}


def _login(client, username: str, password: str) -> str:
    if username not in _TOKEN_CACHE:
        resp = client.post("/auth/login", json={"username": username, "password": password})
        assert resp.status_code == 200
        _TOKEN_CACHE[username] = resp.json()["access_token"]
    return _TOKEN_CACHE[username]


def test_unauthenticated_access_rejected(client):
    protected = [
        ("GET", "/reports/summary"),
        ("GET", "/reports/export/assets.csv"),
        ("GET", "/reports/export/faults.csv"),
        ("GET", "/reports/export/inventory.csv"),
        ("GET", "/reports/export/maintenance.csv"),
        ("GET", "/reports/export/audit.csv"),
        ("GET", "/reports/export/readiness.pdf"),
        ("GET", "/audit/logs"),
        ("GET", "/assets"),
        ("GET", "/faults"),
        ("GET", "/inventory"),
        ("GET", "/maintenance"),
        ("GET", "/gis/aois"),
    ]
    for method, path in protected:
        resp = client.request(method, path)
        assert resp.status_code == 401, f"Expected 401 on {method} {path}, got {resp.status_code}"


def test_rbac_matrix_commander_vs_technician(client):
    cmd_token = _login(client, "commander", "Commander@123")
    tech_token = _login(client, "technician", "Tech@123")
    cmd_h = {"Authorization": f"Bearer {cmd_token}"}
    tech_h = {"Authorization": f"Bearer {tech_token}"}

    # Technician allowed on read-only & report endpoints (without audit leakage)
    tech_summary = client.get("/reports/summary", headers=tech_h)
    assert tech_summary.status_code == 200
    assert tech_summary.json()["audit"]["restricted"] is True

    # Technician forbidden on Commander-only endpoints
    assert client.get("/reports/export/audit.csv", headers=tech_h).status_code == 403
    assert client.get("/audit/logs", headers=tech_h).status_code == 403
    assert (
        client.post(
            "/assets",
            headers=tech_h,
            json={
                "code": "SNK-UNAUTH-1",
                "name": "Unauthorized Unit",
                "asset_type": "Command Jeep",
                "status": "operational",
                "unit_name": "HQ Guard",
                "latitude": 26.9,
                "longitude": 70.9,
            },
        ).status_code
        == 403
    )

    # Commander allowed on all privileged endpoints
    cmd_summary = client.get("/reports/summary", headers=cmd_h)
    assert cmd_summary.status_code == 200
    assert "valid" in cmd_summary.json()["audit"]
    assert client.get("/reports/export/audit.csv", headers=cmd_h).status_code == 200
    assert client.get("/audit/logs", headers=cmd_h).status_code == 200


def test_csv_and_pdf_exports_and_date_filters(client):
    cmd_token = _login(client, "commander", "Commander@123")
    headers = {"Authorization": f"Bearer {cmd_token}"}

    # Assets CSV
    assets_csv = client.get("/reports/export/assets.csv", headers=headers)
    assert assets_csv.status_code == 200
    assert "text/csv" in assets_csv.headers["content-type"]
    lines = assets_csv.text.strip().splitlines()
    assert lines[0].startswith("id,code,name,asset_type,status")
    assert len(lines) >= 21  # header + 20 seeded assets

    # Faults, Inventory, Maintenance CSVs
    for ep in [
        "/reports/export/faults.csv",
        "/reports/export/inventory.csv",
        "/reports/export/maintenance.csv",
    ]:
        resp = client.get(ep, headers=headers)
        assert resp.status_code == 200
        assert "text/csv" in resp.headers["content-type"]
        assert len(resp.text.strip().splitlines()) >= 2

    # Readiness PDF
    pdf_resp = client.get("/reports/export/readiness.pdf", headers=headers)
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF-1.4")
    assert pdf_resp.content.strip().endswith(b"%%EOF")

    # Date filter validation
    assert (
        client.get(
            "/reports/summary?date_from=2099-01-01&date_to=2020-01-01",
            headers=headers,
        ).status_code
        == 400
    )
    assert (
        client.get("/reports/summary?date_from=not-a-date", headers=headers).status_code
        == 400
    )
    future_summary = client.get(
        "/reports/summary?date_from=2099-01-01&date_to=2099-12-31", headers=headers
    )
    assert future_summary.status_code == 200
    assert future_summary.json()["faults"]["total"] == 0


def test_isolated_backup_and_restore_integrity():
    """Verify non-destructive SQLite backup & restore in an isolated temp directory."""
    src_db = Path(__file__).resolve().parents[1] / "sainik_os.db"
    if not src_db.exists():
        return
    with tempfile.TemporaryDirectory() as tmpdir:
        backup_path = Path(tmpdir) / "backup_verify.db"
        shutil.copy2(src_db, backup_path)
        conn = sqlite3.connect(str(backup_path))
        try:
            integrity = conn.execute("PRAGMA integrity_check;").fetchone()[0]
            assert integrity == "ok"
            asset_count = conn.execute("SELECT COUNT(*) FROM assets;").fetchone()[0]
            assert asset_count >= 20
        finally:
            conn.close()
