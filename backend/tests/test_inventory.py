from fastapi.testclient import TestClient


def _login(client: TestClient, username: str, password: str) -> str:
    resp = client.post("/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200
    return resp.json()["access_token"]


def test_seeded_inventory_and_filters(client: TestClient):
    token = _login(client, "commander", "Commander@123")
    headers = {"Authorization": f"Bearer {token}"}

    all_items = client.get("/inventory", headers=headers)
    assert all_items.status_code == 200
    assert len(all_items.json()) >= 8

    low_items = client.get("/inventory?stock_level=low", headers=headers).json()
    assert all(0 < i["quantity_available"] <= i["minimum_stock_level"] for i in low_items)

    out_items = client.get("/inventory?stock_level=out", headers=headers).json()
    assert all(i["quantity_available"] == 0 for i in out_items)

    spare_parts = client.get("/inventory?spare_parts_only=true", headers=headers).json()
    assert all(i["is_spare_part"] is True for i in spare_parts)


def test_technician_cannot_adjust_stock_or_authorize_maintenance(client: TestClient):
    tech_token = _login(client, "technician", "Tech@123")
    headers = {"Authorization": f"Bearer {tech_token}"}

    create_resp = client.post(
        "/inventory",
        headers=headers,
        json={"item_code": "SP-UNAUTH", "name": "Blocked Part", "quantity_available": 5},
    )
    assert create_resp.status_code == 403

    adj_resp = client.post(
        "/inventory/1/adjust",
        headers=headers,
        json={"quantity_delta": 5, "notes": "Unauthorized"},
    )
    assert adj_resp.status_code == 403

    maint_resp = client.post(
        "/maintenance",
        headers=headers,
        json={"asset_id": 1, "title": "Unauthorized Maint"},
    )
    assert maint_resp.status_code == 403


def test_inventory_stock_movements_prevent_negative_stock(client: TestClient):
    cmd_token = _login(client, "commander", "Commander@123")
    headers = {"Authorization": f"Bearer {cmd_token}"}

    created = client.post(
        "/inventory",
        headers=headers,
        json={
            "item_code": "SP-TEST-99",
            "name": "Test Actuator",
            "category": "Hydraulics",
            "is_spare_part": True,
            "quantity_available": 4,
            "minimum_stock_level": 2,
        },
    )
    assert created.status_code == 201
    item_id = created.json()["id"]

    # Negative stock must be rejected
    bad_adj = client.post(
        f"/inventory/{item_id}/adjust",
        headers=headers,
        json={"quantity_delta": -10, "notes": "Too much"},
    )
    assert bad_adj.status_code == 400

    # Reserve 2 -> available 2, reserved 2
    res = client.post(
        f"/inventory/{item_id}/reserve",
        headers=headers,
        json={"quantity": 2, "notes": "Reserve for overhaul"},
    )
    assert res.status_code == 200
    assert res.json()["quantity_available"] == 2
    assert res.json()["reserved_quantity"] == 2

    # Issue 2 -> consumes reserved first -> available 2, reserved 0
    iss = client.post(
        f"/inventory/{item_id}/issue",
        headers=headers,
        json={"quantity": 2, "notes": "Issued to bay 1"},
    )
    assert iss.status_code == 200
    assert iss.json()["quantity_available"] == 2
    assert iss.json()["reserved_quantity"] == 0

    # Return 1 -> available 3
    ret = client.post(
        f"/inventory/{item_id}/return",
        headers=headers,
        json={"quantity": 1, "notes": "Unused"},
    )
    assert ret.status_code == 200
    assert ret.json()["quantity_available"] == 3

    movements = client.get(f"/inventory/movements?item_id={item_id}", headers=headers).json()
    assert len(movements) >= 4


def test_fault_to_maintenance_to_readiness_workflow(client: TestClient):
    cmd_token = _login(client, "commander", "Commander@123")
    tech_token = _login(client, "technician", "Tech@123")
    cmd_hdr = {"Authorization": f"Bearer {cmd_token}"}
    tech_hdr = {"Authorization": f"Bearer {tech_token}"}

    # Find operational asset
    op_assets = client.get("/assets?status=operational", headers=tech_hdr).json()
    target = op_assets[0]
    summary_start = client.get("/dashboard/summary", headers=cmd_hdr).json()

    # 1. Technician submits critical fault
    fault = client.post(
        "/faults",
        headers=tech_hdr,
        json={
            "asset_id": target["id"],
            "title": "Main Hydraulic Pump Failure",
            "description": "Pump pressure zeroed out.",
            "severity": "critical",
        },
    ).json()

    # 2. Commander authorizes maintenance
    maint = client.post(
        "/maintenance",
        headers=cmd_hdr,
        json={
            "asset_id": target["id"],
            "fault_id": fault["id"],
            "title": "Replace Hydraulic Pump",
            "notes": "Authorized depot repair",
        },
    )
    assert maint.status_code == 201
    maint_id = maint.json()["id"]

    summary_mid = client.get("/dashboard/summary", headers=cmd_hdr).json()
    assert summary_mid["maintenance_backlog"] == summary_start["maintenance_backlog"] + 1
    assert summary_mid["open_critical_faults"] >= 1

    # 3. Commander completes maintenance -> fault resolved, asset operational
    done = client.patch(
        f"/maintenance/{maint_id}",
        headers=cmd_hdr,
        json={"status": "completed", "notes": "Pump replaced and tested"},
    )
    assert done.status_code == 200
    assert done.json()["status"] == "completed"

    summary_end = client.get("/dashboard/summary", headers=cmd_hdr).json()
    assert summary_end["maintenance_backlog"] == summary_start["maintenance_backlog"]
    assert summary_end["operational_assets"] == summary_start["operational_assets"]


def test_inventory_unit_scope_privacy_and_report_totals(client: TestClient, monkeypatch):
    from app.config import settings
    from app.database import SessionLocal
    from app.models import User
    from app.auth import hash_password

    cmd_token = _login(client, "commander", "Commander@123")
    cmd_hdr = {"Authorization": f"Bearer {cmd_token}"}

    # Ensure a second-unit technician exists (Bravo Battery)
    db = SessionLocal()
    try:
        bravo_user = db.query(User).filter(User.username == "tech_bravo").first()
        if not bravo_user:
            db.add(
                User(
                    username="tech_bravo",
                    email="tech_bravo@sainikos.local",
                    full_name="Cpl. Bravo Tech",
                    role="technician",
                    unit_name="Bravo Battery",
                    hashed_password=hash_password("Tech@123"),
                    is_active=True,
                )
            )
            db.commit()
    finally:
        db.close()

    alpha_hdr = {"Authorization": f"Bearer {_login(client, 'technician', 'Tech@123')}"}
    bravo_hdr = {"Authorization": f"Bearer {_login(client, 'tech_bravo', 'Tech@123')}"}

    # Create unit-scoped inventory items for Alpha Squadron and Bravo Battery
    alpha_item = client.post(
        "/inventory",
        headers=cmd_hdr,
        json={
            "item_code": "SP-ALPHA-UNIT1",
            "name": "Alpha Optics Kit",
            "unit_name": "Alpha Squadron",
            "quantity_available": 7,
            "minimum_stock_level": 2,
        },
    )
    assert alpha_item.status_code == 201
    alpha_id = alpha_item.json()["id"]

    bravo_item = client.post(
        "/inventory",
        headers=cmd_hdr,
        json={
            "item_code": "SP-BRAVO-UNIT1",
            "name": "Bravo Firing Pin",
            "unit_name": "Bravo Battery",
            "quantity_available": 11,
            "minimum_stock_level": 3,
        },
    )
    assert bravo_item.status_code == 201
    bravo_id = bravo_item.json()["id"]

    # With strict scope disabled, technician can access both
    monkeypatch.setattr(settings, "PRIVACY_STRICT_UNIT_SCOPE", False)
    assert client.get(f"/inventory/{bravo_id}", headers=alpha_hdr).status_code == 200

    # With strict scope enabled, enforce unit isolation across listing, detail, movements, summary & CSV
    monkeypatch.setattr(settings, "PRIVACY_STRICT_UNIT_SCOPE", True)

    alpha_list = client.get("/inventory", headers=alpha_hdr).json()
    alpha_codes = {i["item_code"] for i in alpha_list}
    assert "SP-ALPHA-UNIT1" in alpha_codes
    assert "SP-BRAVO-UNIT1" not in alpha_codes

    bravo_list = client.get("/inventory", headers=bravo_hdr).json()
    bravo_codes = {i["item_code"] for i in bravo_list}
    assert "SP-BRAVO-UNIT1" in bravo_codes
    assert "SP-ALPHA-UNIT1" not in bravo_codes

    # Cross-unit detail access -> 403
    assert client.get(f"/inventory/{bravo_id}", headers=alpha_hdr).status_code == 403
    assert client.get(f"/inventory/{alpha_id}", headers=bravo_hdr).status_code == 403

    # Cross-unit movements must not leak
    alpha_movs = client.get("/inventory/movements", headers=alpha_hdr).json()
    assert all(m["item_code"] != "SP-BRAVO-UNIT1" for m in alpha_movs)

    # Reports summary inventory aggregates must reflect only authorized unit records
    alpha_summary = client.get("/reports/summary", headers=alpha_hdr).json()["inventory"]
    assert alpha_summary["total_items"] == 1
    assert alpha_summary["total_quantity"] == 7

    bravo_summary = client.get("/reports/summary", headers=bravo_hdr).json()["inventory"]
    assert bravo_summary["total_items"] == 1
    assert bravo_summary["total_quantity"] == 11

    # CSV export must not leak cross-unit items
    alpha_csv = client.get("/reports/export/inventory.csv", headers=alpha_hdr).text
    assert "SP-ALPHA-UNIT1" in alpha_csv
    assert "SP-BRAVO-UNIT1" not in alpha_csv

    # Commander retains full cross-unit visibility
    cmd_summary = client.get("/reports/summary", headers=cmd_hdr).json()["inventory"]
    assert cmd_summary["total_items"] >= 2
    assert cmd_summary["total_quantity"] >= 18
