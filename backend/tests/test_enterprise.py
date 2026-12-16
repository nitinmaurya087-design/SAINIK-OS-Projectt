import io
from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.models import AuditLog


def _login(client: TestClient, username: str, password: str) -> str:
    resp = client.post("/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200
    return resp.json()["access_token"]


def test_security_headers_and_enhanced_health(client: TestClient):
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["database"] == "connected"
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "DENY"


def test_audit_hash_chain_verification_and_tamper_detection(client: TestClient):
    cmd_hdr = {"Authorization": f"Bearer {_login(client, 'commander', 'Commander@123')}"}
    tech_hdr = {"Authorization": f"Bearer {_login(client, 'technician', 'Tech@123')}"}

    # Trigger an audited fault creation
    client.post(
        "/faults",
        headers=tech_hdr,
        json={
            "asset_id": 1,
            "title": "Audit Chain Test Fault",
            "description": "Verifying SHA-256 chain.",
            "severity": "low",
        },
    )
    ok = client.get("/audit/verify", headers=cmd_hdr).json()
    assert ok["valid"] is True
    assert ok["total_entries"] >= 1

    # Tamper with the latest audit entry in DB and verify detection
    db = SessionLocal()
    try:
        entry = db.query(AuditLog).order_by(AuditLog.id.desc()).first()
        original_action = entry.action
        entry.action = "TAMPERED_ACTION"
        db.commit()

        broken = client.get("/audit/verify", headers=cmd_hdr).json()
        assert broken["valid"] is False
        assert broken["broken_at_id"] == entry.id

        # Restore so subsequent tests see a valid chain
        entry.action = original_action
        db.commit()
    finally:
        db.close()

    restored = client.get("/audit/verify", headers=cmd_hdr).json()
    assert restored["valid"] is True


def test_centralized_readiness_matches_dashboard(client: TestClient):
    hdr = {"Authorization": f"Bearer {_login(client, 'commander', 'Commander@123')}"}
    r = client.get("/readiness", headers=hdr).json()
    d = client.get("/dashboard/summary", headers=hdr).json()
    assert 0.0 <= r["readiness_score"] <= 100.0
    assert r["readiness_status"] in {"GREEN", "YELLOW", "RED"}
    assert r["readiness_score"] == d["readiness_score"]
    assert r["readiness_status"] == d["readiness_status"]


def test_fault_photo_upload_validation_and_traversal_protection(client: TestClient):
    hdr = {"Authorization": f"Bearer {_login(client, 'technician', 'Tech@123')}"}

    # Reject unsupported MIME
    bad = client.post(
        "/faults/1/photos",
        headers=hdr,
        files={"file": ("malware.exe", io.BytesIO(b"MZ"), "application/octet-stream")},
    )
    assert bad.status_code == 400

    # Accept valid tiny PNG
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    ok = client.post(
        "/faults/1/photos",
        headers=hdr,
        files={"file": ("damage.png", io.BytesIO(png_bytes), "image/png")},
    )
    assert ok.status_code == 201
    filename = ok.json()["filename"]

    photos = client.get("/faults/1/photos", headers=hdr).json()
    assert any(p["filename"] == filename for p in photos)

    unauth_dl = client.get(f"/uploads/{filename}")
    assert unauth_dl.status_code == 401

    dl = client.get(f"/uploads/{filename}", headers=hdr)
    assert dl.status_code == 200

    trav = client.get("/uploads/..%2F..%2Fetc%2Fpasswd", headers=hdr)
    assert trav.status_code in {400, 404}


def test_asset_qr_token_spare_parts_radar_and_gps_provider(client: TestClient):
    hdr = {"Authorization": f"Bearer {_login(client, 'commander', 'Commander@123')}"}

    qr = client.get("/assets/1/qr-token", headers=hdr)
    assert qr.status_code == 200
    assert len(qr.json()["sig"]) == 16

    radar = client.get("/inventory/radar", headers=hdr)
    assert radar.status_code == 200
    assert "radar_series" in radar.json()
    assert "shortages" in radar.json()

    gps = client.get("/telemetry/provider", headers=hdr)
    assert gps.status_code == 200
    assert gps.json()["provider"] == "simulator"


def test_unit_level_privacy_and_temporary_visibility_grants(client: TestClient):
    cmd_hdr = {"Authorization": f"Bearer {_login(client, 'commander', 'Commander@123')}"}
    tech_hdr = {"Authorization": f"Bearer {_login(client, 'technician', 'Tech@123')}"}

    # Technician in unit scope sees only Alpha Squadron initially
    scoped = client.get("/assets?privacy_scope=unit", headers=tech_hdr).json()
    assert all(a["unit_name"] == "Alpha Squadron" for a in scoped)

    # Commander grants temporary visibility to Bravo Battery
    grant = client.post(
        "/privacy/grants",
        headers=cmd_hdr,
        json={
            "unit_name": "Bravo Battery",
            "grant_type": "exercise",
            "reason": "Demo joint exercise",
            "duration_minutes": 30,
        },
    )
    assert grant.status_code == 201
    gid = grant.json()["id"]

    scoped_after = client.get("/assets?privacy_scope=unit", headers=tech_hdr).json()
    units = {a["unit_name"] for a in scoped_after}
    assert "Bravo Battery" in units

    # Revoke grant -> Bravo Battery hidden again
    rev = client.post(f"/privacy/grants/{gid}/revoke", headers=cmd_hdr)
    assert rev.status_code == 200
    scoped_revoked = client.get("/assets?privacy_scope=unit", headers=tech_hdr).json()
    assert "Bravo Battery" not in {a["unit_name"] for a in scoped_revoked}
