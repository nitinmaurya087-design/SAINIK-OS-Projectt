from datetime import datetime, timedelta, timezone
import jwt
from app.config import settings


def _headers(client, username: str, password: str) -> dict[str, str]:
    res = client.post("/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_public_contact_persistence_duplicate_protection_and_rbac(client):
    commander_headers = _headers(client, "commander", "Commander@123")
    technician_headers = _headers(client, "technician", "Tech@123")

    payload = {
        "full_name": "Major Vikram Rathore",
        "email": "vikram.rathore@example.test",
        "organization": "Western Command Signals",
        "mission_scope": "Geospatial & Offline Sync Evaluation",
        "message": "Requesting sandbox evaluation for 12 forward units.",
    }

    res1 = client.post("/public/contact", json=payload)
    assert res1.status_code == 201
    body1 = res1.json()
    assert body1["persisted"] is True
    assert body1["duplicate"] is False
    assert body1["email_delivery_configured"] is False
    assert body1["reference_id"].startswith("SNK-REQ-")

    # Duplicate submission within 10 minutes should return existing reference_id
    res2 = client.post("/public/contact", json=payload)
    assert res2.status_code == 201
    body2 = res2.json()
    assert body2["duplicate"] is True
    assert body2["reference_id"] == body1["reference_id"]

    # Technician cannot list contact requests
    tech_list = client.get("/public/contact", headers=technician_headers)
    assert tech_list.status_code == 403

    # Commander can list and see the persisted request
    cmd_list = client.get("/public/contact", headers=commander_headers)
    assert cmd_list.status_code == 200
    refs = [row["reference_id"] for row in cmd_list.json()]
    assert body1["reference_id"] in refs


def test_jwt_validation_malformed_expired_and_role_escalation(client):
    technician_headers = _headers(client, "technician", "Tech@123")

    # Malformed token
    bad = client.get("/auth/me", headers={"Authorization": "Bearer not-a-valid-jwt"})
    assert bad.status_code == 401

    # Expired token
    expired_token = jwt.encode(
        {
            "sub": "1",
            "role": "commander",
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )
    exp_res = client.get("/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
    assert exp_res.status_code == 401

    # Forged signature claiming commander role
    forged = jwt.encode(
        {
            "sub": "2",
            "role": "commander",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=30),
        },
        "wrong-secret-key",
        algorithm=settings.ALGORITHM,
    )
    forged_res = client.get("/security/overview", headers={"Authorization": f"Bearer {forged}"})
    assert forged_res.status_code == 401

    # Technician cannot access Commander-only endpoints
    for path in ["/security/overview", "/audit/logs", "/public/contact"]:
        r = client.get(path, headers=technician_headers)
        assert r.status_code == 403
