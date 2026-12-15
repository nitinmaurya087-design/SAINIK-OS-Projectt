from fastapi.testclient import TestClient


def _login(client: TestClient, username: str, password: str) -> str:
    resp = client.post("/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200
    return resp.json()["access_token"]


def test_gis_status_and_geojson_features(client: TestClient):
    cmd_hdr = {"Authorization": f"Bearer {_login(client, 'commander', 'Commander@123')}"}

    status_resp = client.get("/gis/status", headers=cmd_hdr)
    assert status_resp.status_code == 200
    s = status_resp.json()
    assert s["adapter"] == "sainik-geotwin-adapter"
    assert s["geotwin_ml_enabled"] is False

    fc = client.get("/gis/features", headers=cmd_hdr).json()
    assert fc["type"] == "FeatureCollection"
    asset_feats = [f for f in fc["features"] if f["properties"]["feature_kind"] == "asset"]
    aoi_feats = [f for f in fc["features"] if f["properties"]["feature_kind"] == "aoi"]
    assert len(asset_feats) >= 20
    assert len(aoi_feats) >= 2


def test_gis_aoi_validation_analysis_and_rbac(client: TestClient):
    cmd_hdr = {"Authorization": f"Bearer {_login(client, 'commander', 'Commander@123')}"}
    tech_hdr = {"Authorization": f"Bearer {_login(client, 'technician', 'Tech@123')}"}

    # Reject out-of-bounds coordinates
    bad = client.post(
        "/gis/aois",
        headers=tech_hdr,
        json={
            "name": "Invalid AOI",
            "aoi_type": "polygon",
            "unit_name": "Alpha Squadron",
            "geometry": {
                "type": "Polygon",
                "coordinates": [[[999, 26.9], [70.92, 26.9], [70.92, 26.92], [999, 26.9]]],
            },
        },
    )
    assert bad.status_code == 400

    # Create valid AOI
    created = client.post(
        "/gis/aois",
        headers=tech_hdr,
        json={
            "name": "Test Tactical Box",
            "aoi_type": "polygon",
            "unit_name": "Alpha Squadron",
            "geometry": {
                "type": "Polygon",
                "coordinates": [[[70.89, 26.90], [70.94, 26.90], [70.94, 26.94], [70.89, 26.94], [70.89, 26.90]]],
            },
        },
    )
    assert created.status_code == 201
    aoi_id = created.json()["id"]
    assert created.json()["area_sq_km"] > 0

    # Analyze AOI (local geometric + ML graceful fallback)
    analysis = client.post(f"/gis/aois/{aoi_id}/analyze", headers=tech_hdr)
    assert analysis.status_code == 200
    a_data = analysis.json()
    assert a_data["assets_inside"] >= 1
    assert a_data["ml_worker"]["status"] == "disabled_local_fallback"

    # Technician cannot delete AOI; Commander can
    assert client.delete(f"/gis/aois/{aoi_id}", headers=tech_hdr).status_code == 403
    assert client.delete(f"/gis/aois/{aoi_id}", headers=cmd_hdr).status_code == 204
