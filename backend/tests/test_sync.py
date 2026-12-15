from concurrent.futures import ThreadPoolExecutor
import uuid

from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.models import Fault, ProcessedOperation


def _login(client: TestClient, username: str, password: str) -> str:
    resp = client.post("/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200
    return resp.json()["access_token"]


def test_sync_unauthenticated_rejected(client: TestClient):
    push = client.post(
        "/sync/push",
        json={
            "operations": [
                {
                    "op_id": str(uuid.uuid4()),
                    "operation_type": "CREATE_FAULT",
                    "entity_type": "fault",
                    "local_id": "local-unauth",
                    "asset_id": 1,
                    "payload": {"title": "Test", "description": "Test desc", "severity": "low"},
                }
            ]
        },
    )
    assert push.status_code == 401
    pull = client.get("/sync/pull?since=0")
    assert pull.status_code == 401


def test_sync_push_accepts_and_deduplicates_by_op_id(client: TestClient):
    tech_token = _login(client, "technician", "Tech@123")
    headers = {"Authorization": f"Bearer {tech_token}"}

    asset1 = client.get("/assets/1", headers=headers).json()
    op_id = str(uuid.uuid4())
    payload = {
        "operations": [
            {
                "op_id": op_id,
                "operation_type": "CREATE_FAULT",
                "entity_type": "fault",
                "local_id": "local-1",
                "asset_id": 1,
                "base_version": asset1["version"],
                "payload": {
                    "title": "Offline Radiator Fault",
                    "description": "Captured while offline in sector 7.",
                    "severity": "high",
                },
            }
        ]
    }

    first = client.post("/sync/push", headers=headers, json=payload)
    assert first.status_code == 200
    r1 = first.json()["results"][0]
    assert r1["status"] == "accepted"
    assert r1["server_id"] is not None

    # Retry exact same op_id -> duplicate with original server_id
    second = client.post("/sync/push", headers=headers, json=payload)
    assert second.status_code == 200
    r2 = second.json()["results"][0]
    assert r2["status"] == "duplicate"
    assert r2["server_id"] == r1["server_id"]

    # Different op_id -> creates a new fault
    payload2 = {
        "operations": [
            {
                **payload["operations"][0],
                "op_id": str(uuid.uuid4()),
                "local_id": "local-2",
                "base_version": None,
                "payload": {
                    "title": "Second Distinct Fault",
                    "description": "Different operation ID creates second fault.",
                    "severity": "medium",
                },
            }
        ]
    }
    third = client.post("/sync/push", headers=headers, json=payload2)
    assert third.status_code == 200
    r3 = third.json()["results"][0]
    assert r3["status"] == "accepted"
    assert r3["server_id"] != r1["server_id"]


def test_sync_push_invalid_asset_and_unauthorized_op_rejected(client: TestClient):
    tech_token = _login(client, "technician", "Tech@123")
    headers = {"Authorization": f"Bearer {tech_token}"}

    resp = client.post(
        "/sync/push",
        headers=headers,
        json={
            "operations": [
                {
                    "op_id": str(uuid.uuid4()),
                    "operation_type": "CREATE_FAULT",
                    "entity_type": "fault",
                    "local_id": "local-bad-asset",
                    "asset_id": 999999,
                    "payload": {
                        "title": "Missing Asset Fault",
                        "description": "Should be rejected.",
                        "severity": "low",
                    },
                },
                {
                    "op_id": str(uuid.uuid4()),
                    "operation_type": "UPDATE_ASSET_STATUS",
                    "entity_type": "asset",
                    "local_id": "local-unauth-asset",
                    "asset_id": 1,
                    "base_version": 1,
                    "payload": {"status": "operational"},
                },
            ]
        },
    )
    assert resp.status_code == 200
    results = resp.json()["results"]
    assert results[0]["status"] == "rejected"
    assert results[1]["status"] == "rejected"

    # Rejected ops should not create Fault or ProcessedOperation rows for invalid asset
    db = SessionLocal()
    try:
        assert (
            db.query(ProcessedOperation)
            .filter(ProcessedOperation.op_id == results[0]["op_id"])
            .first()
            is None
        )
    finally:
        db.close()


def test_sync_push_version_conflict(client: TestClient):
    cmd_token = _login(client, "commander", "Commander@123")
    tech_token = _login(client, "technician", "Tech@123")
    cmd_headers = {"Authorization": f"Bearer {cmd_token}"}
    tech_headers = {"Authorization": f"Bearer {tech_token}"}

    # Update asset 2 on server so its version increments
    asset_before = client.get("/assets/2", headers=cmd_headers).json()
    stale_version = asset_before["version"]
    upd = client.patch("/assets/2", headers=cmd_headers, json={"unit_name": "Bravo Squadron"})
    assert upd.status_code == 200
    assert upd.json()["version"] == stale_version + 1

    # Technician pushes with stale base_version
    push = client.post(
        "/sync/push",
        headers=tech_headers,
        json={
            "operations": [
                {
                    "op_id": str(uuid.uuid4()),
                    "operation_type": "CREATE_FAULT",
                    "entity_type": "fault",
                    "local_id": "local-conflict",
                    "asset_id": 2,
                    "base_version": stale_version,
                    "payload": {
                        "title": "Stale Version Fault",
                        "description": "Should trigger conflict response.",
                        "severity": "medium",
                    },
                }
            ]
        },
    )
    assert push.status_code == 200
    res = push.json()["results"][0]
    assert res["status"] == "conflict"
    assert res["conflict"]["local_version"] == stale_version
    assert res["conflict"]["server_version"] == stale_version + 1


def test_sync_pull_cursor_and_pagination(client: TestClient):
    cmd_token = _login(client, "commander", "Commander@123")
    headers = {"Authorization": f"Bearer {cmd_token}"}

    page1 = client.get("/sync/pull?since=0&limit=2", headers=headers).json()
    assert len(page1["changes"]) <= 2
    assert page1["next_cursor"] >= 0

    if page1["has_more"]:
        page2 = client.get(
            f"/sync/pull?since={page1['next_cursor']}&limit=2", headers=headers
        ).json()
        p1_seqs = [c["seq"] for c in page1["changes"]]
        p2_seqs = [c["seq"] for c in page2["changes"]]
        assert all(s > page1["next_cursor"] for s in p2_seqs)
        assert set(p1_seqs).isdisjoint(set(p2_seqs))

    # Pulling past latest cursor returns empty changes and same cursor
    tail = client.get("/sync/pull?since=999999&limit=50", headers=headers).json()
    assert tail["changes"] == []
    assert tail["next_cursor"] == 999999
    assert tail["has_more"] is False


def test_concurrent_duplicate_op_id_creates_single_fault(client: TestClient):
    tech_token = _login(client, "technician", "Tech@123")
    headers = {"Authorization": f"Bearer {tech_token}"}
    op_id = str(uuid.uuid4())
    unique_title = f"Concurrent Test {op_id[:8]}"
    body = {
        "operations": [
            {
                "op_id": op_id,
                "operation_type": "CREATE_FAULT",
                "entity_type": "fault",
                "local_id": "local-concurrent",
                "asset_id": 3,
                "payload": {
                    "title": unique_title,
                    "description": "Testing concurrent duplicate delivery.",
                    "severity": "low",
                },
            }
        ]
    }

    def send():
        return client.post("/sync/push", headers=headers, json=body).json()["results"][0]

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(send)
        f2 = pool.submit(send)
        r1, r2 = f1.result(), f2.result()

    statuses = {r1["status"], r2["status"]}
    assert statuses <= {"accepted", "duplicate"}
    assert r1["server_id"] == r2["server_id"]

    db = SessionLocal()
    try:
        count = db.query(Fault).filter(Fault.title == unique_title).count()
        assert count == 1
    finally:
        db.close()


def test_sync_push_failed_transaction_rolls_back(client: TestClient, monkeypatch):
    tech_token = _login(client, "technician", "Tech@123")
    headers = {"Authorization": f"Bearer {tech_token}"}
    unique_title = f"Rollback Fault {uuid.uuid4().hex[:8]}"

    from app import sync_service

    def boom(*args, **kwargs):
        raise RuntimeError("Simulated change-log failure")

    monkeypatch.setattr(sync_service, "record_sync_change", boom)

    resp = client.post(
        "/sync/push",
        headers=headers,
        json={
            "operations": [
                {
                    "op_id": str(uuid.uuid4()),
                    "operation_type": "CREATE_FAULT",
                    "entity_type": "fault",
                    "local_id": "local-rollback",
                    "asset_id": 1,
                    "payload": {
                        "title": unique_title,
                        "description": "Must roll back completely.",
                        "severity": "medium",
                    },
                }
            ]
        },
    )
    assert resp.status_code == 200
    assert resp.json()["results"][0]["status"] == "retryable_error"

    db = SessionLocal()
    try:
        assert db.query(Fault).filter(Fault.title == unique_title).count() == 0
    finally:
        db.close()
