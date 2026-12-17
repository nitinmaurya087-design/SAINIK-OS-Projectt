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
        "wrong-secret-key-for-forged-jwt-test",
        algorithm=settings.ALGORITHM,
    )
    forged_res = client.get("/security/overview", headers={"Authorization": f"Bearer {forged}"})
    assert forged_res.status_code == 401

    # Technician cannot access Commander-only endpoints
    for path in ["/security/overview", "/audit/logs", "/public/contact"]:
        r = client.get(path, headers=technician_headers)
        assert r.status_code == 403


def test_contact_notification_smtp_provider_hook(monkeypatch):
    from app.main import _send_contact_notification_email
    from app.models import ContactRequest

    row = ContactRequest(
        reference_id="SNK-REQ-TESTSMTP",
        full_name="Col. Test",
        email="col.test@example.test",
        organization="Test Unit",
        mission_scope="Evaluation",
        message="Testing provider-ready SMTP hook.",
    )

    # Unconfigured by default
    monkeypatch.setattr(settings, "SMTP_HOST", "")
    monkeypatch.setattr(settings, "CONTACT_NOTIFY_TO", "")
    assert _send_contact_notification_email(row) == (False, False)

    # Configured with mock SMTP client
    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=8):
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self):
            pass

        def login(self, user, pwd):
            pass

        def send_message(self, msg):
            sent_messages.append(msg)

    import smtplib
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(settings, "SMTP_HOST", "smtp.example.test")
    monkeypatch.setattr(settings, "SMTP_PORT", 587)
    monkeypatch.setattr(settings, "SMTP_USER", "notifier@example.test")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "mock-pass")
    monkeypatch.setattr(settings, "CONTACT_NOTIFY_TO", "cmd@example.test")

    configured, sent = _send_contact_notification_email(row)
    assert (configured, sent) == (True, True)
    assert len(sent_messages) == 1
    assert "SNK-REQ-TESTSMTP" in sent_messages[0]["Subject"]


def test_public_contact_smtp_configured_and_failure_endpoint_regression(client, monkeypatch, caplog):
    import logging
    import smtplib

    # Clear rate limit bucket for testclient IP
    from app.main import _contact_attempts
    _contact_attempts.clear()

    # 1. Configured and succeeding SMTP via POST /public/contact
    sent_messages = []

    class SuccessSMTP:
        def __init__(self, host, port, timeout=8):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self):
            pass

        def login(self, user, pwd):
            pass

        def send_message(self, msg):
            sent_messages.append(msg)

    monkeypatch.setattr(smtplib, "SMTP", SuccessSMTP)
    monkeypatch.setattr(settings, "SMTP_HOST", "smtp.example.test")
    monkeypatch.setattr(settings, "SMTP_PORT", 587)
    monkeypatch.setattr(settings, "SMTP_USER", "notifier@example.test")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "super-secret-smtp-pass")
    monkeypatch.setattr(settings, "SMTP_FROM", "noreply@example.test")
    monkeypatch.setattr(settings, "CONTACT_NOTIFY_TO", "cmd@example.test")
    monkeypatch.setattr(settings, "SMTP_USE_TLS", True)

    ok_res = client.post(
        "/public/contact",
        json={
            "full_name": "Capt. Priya Nair",
            "email": "priya.nair@example.test",
            "organization": "Southern Signals",
            "mission_scope": "Field Ops",
            "message": "Requesting evaluation of offline sync capabilities.",
        },
    )
    assert ok_res.status_code == 201
    ok_body = ok_res.json()
    assert ok_body["persisted"] is True
    assert ok_body["email_delivery_configured"] is True
    assert ok_body["email_sent"] is True
    assert ok_body["email_status"] == "sent"
    assert len(sent_messages) == 1

    # 2. Failing SMTP must still persist request, report failed delivery, and never leak secrets/PII
    class FailingSMTP:
        def __init__(self, host, port, timeout=8):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self):
            pass

        def login(self, user, pwd):
            raise smtplib.SMTPAuthenticationError(535, b"Invalid credentials")

        def send_message(self, msg):
            pass

    monkeypatch.setattr(smtplib, "SMTP", FailingSMTP)
    with caplog.at_level(logging.WARNING, logger="sainik_os"):
        fail_res = client.post(
            "/public/contact",
            json={
                "full_name": "Maj. Rohan Deshmukh",
                "email": "rohan.deshmukh@example.test",
                "organization": "Eastern Corps",
                "mission_scope": "Security Audit",
                "message": "Testing SMTP failure handling without secret leaks.",
            },
        )
    assert fail_res.status_code == 201
    fail_body = fail_res.json()
    assert fail_body["persisted"] is True
    assert fail_body["email_delivery_configured"] is True
    assert fail_body["email_sent"] is False
    assert fail_body["email_status"] == "failed"
    assert "failed" in fail_body["message"].lower()

    log_text = caplog.text
    assert "super-secret-smtp-pass" not in log_text
    assert "rohan.deshmukh@example.test" not in log_text
    assert "SMTPAuthenticationError" in log_text


def test_security_diagnostics_rbac_and_metrics(client):
    assert client.get("/security/diagnostics").status_code == 401
    tech_headers = _headers(client, "technician", "Tech@123")
    assert client.get("/security/diagnostics", headers=tech_headers).status_code == 403

    cmd_headers = _headers(client, "commander", "Commander@123")
    res = client.get("/security/diagnostics", headers=cmd_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["service"] == "sainik-os-api"
    assert body["database"] == "connected"
    assert body["memory_rss_mb"] > 0
    assert body["uptime_seconds"] >= 0
    assert "cpu_user_seconds" in body
    assert "container_scope_note" in body
    # Ensure no secrets leak
    serialized = str(body)
    assert "SECRET_KEY" not in serialized
    assert "DATABASE_URL" not in serialized
    assert "SMTP_PASSWORD" not in serialized


