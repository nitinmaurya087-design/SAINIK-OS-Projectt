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
