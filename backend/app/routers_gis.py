from datetime import datetime, timezone
import json
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
import httpx
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.audit_service import append_audit_log
from app.auth import get_current_user, require_commander
from app.config import settings
from app.database import get_db
from app.gis_adapter import point_in_polygon, validate_and_normalize_geometry
from app.models import Asset, GeoAOI, User, VisibilityGrant

router = APIRouter(prefix="/gis", tags=["gis-geotwin-adapter"])


class GeoAOICreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=128)
    aoi_type: str = Field(default="polygon", pattern="^(polygon|sector|zone)$")
    unit_name: str = Field(default="Alpha Squadron", min_length=2, max_length=64)
    geometry: dict[str, Any]
    notes: str = Field(default="", max_length=256)


def _permitted_units(db: Session, user: User) -> Optional[set[str]]:
    if user.role == "commander" or not settings.PRIVACY_STRICT_UNIT_SCOPE:
        return None
    now = datetime.now(timezone.utc)
    allowed = {user.unit_name}
    for g in db.query(VisibilityGrant).filter(VisibilityGrant.is_active.is_(True)).all():
        exp = g.expires_at if g.expires_at.tzinfo else g.expires_at.replace(tzinfo=timezone.utc)
        if exp > now:
            allowed.add(g.unit_name)
    return allowed


def _aoi_to_dict(aoi: GeoAOI) -> dict[str, Any]:
    return {
        "id": aoi.id,
        "name": aoi.name,
        "aoi_type": aoi.aoi_type,
        "unit_name": aoi.unit_name,
        "geometry": json.loads(aoi.geometry_json),
        "area_sq_km": aoi.area_sq_km,
        "center_lat": aoi.center_lat,
        "center_lon": aoi.center_lon,
        "notes": aoi.notes,
        "created_by_name": aoi.created_by_name,
        "created_at": aoi.created_at.isoformat() if aoi.created_at else None,
    }


@router.get("/status")
def get_gis_adapter_status(current_user: User = Depends(get_current_user)):
    ml_reachable = False
    if settings.GEOTWIN_ML_ENABLED and settings.GEOTWIN_API_URL:
        try:
            r = httpx.get(f"{settings.GEOTWIN_API_URL.rstrip('/')}/health", timeout=2.0)
            ml_reachable = r.status_code == 200
        except Exception:
            ml_reachable = False
    return {
        "adapter": "sainik-geotwin-adapter",
        "primary_db": "sainik_os",
        "geotwin_ml_enabled": settings.GEOTWIN_ML_ENABLED,
        "geotwin_ml_reachable": ml_reachable,
        "geotwin_mysql_configured": bool(settings.GEOTWIN_MYSQL_URL),
        "capabilities": ["geojson_assets", "aoi_polygons", "2d_maplibre_draw", "3d_cesium_globe", "3d_three_mesh"],
    }


@router.get("/aois")
def list_aois(
    privacy_scope: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(GeoAOI)
    allowed = _permitted_units(db, current_user)
    if allowed is not None or (current_user.role != "commander" and privacy_scope == "unit"):
        if allowed is None:
            allowed = {current_user.unit_name}
        query = query.filter(GeoAOI.unit_name.in_(allowed))
    rows = query.order_by(GeoAOI.created_at.desc()).all()
    return [_aoi_to_dict(r) for r in rows]


@router.post("/aois", status_code=status.HTTP_201_CREATED)
def create_aoi(
    payload: GeoAOICreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        norm_geom, area_sq_km, center_lat, center_lon = validate_and_normalize_geometry(payload.geometry)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    now = datetime.now(timezone.utc)
    aoi = GeoAOI(
        name=payload.name.strip(),
        aoi_type=payload.aoi_type,
        unit_name=payload.unit_name.strip(),
        geometry_json=json.dumps(norm_geom),
        area_sq_km=area_sq_km,
        center_lat=center_lat,
        center_lon=center_lon,
        notes=payload.notes.strip(),
        created_by_id=current_user.id,
        created_by_name=current_user.full_name,
        created_at=now,
        updated_at=now,
    )
    db.add(aoi)
    db.flush()
    append_audit_log(
        db,
        action="AOI_CREATED",
        entity_type="geo_aoi",
        entity_id=aoi.id,
        actor_id=current_user.id,
        actor_name=current_user.full_name,
        details={"name": aoi.name, "area_sq_km": area_sq_km},
    )
    db.commit()
    db.refresh(aoi)
    return _aoi_to_dict(aoi)


@router.delete("/aois/{aoi_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_aoi(
    aoi_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    aoi = db.query(GeoAOI).filter(GeoAOI.id == aoi_id).first()
    if not aoi:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="AOI not found")
    append_audit_log(
        db,
        action="AOI_DELETED",
        entity_type="geo_aoi",
        entity_id=aoi.id,
        actor_id=current_user.id,
        actor_name=current_user.full_name,
        details={"name": aoi.name},
    )
    db.delete(aoi)
    db.commit()


@router.get("/features")
def get_geojson_features(
    privacy_scope: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    asset_q = db.query(Asset)
    aoi_q = db.query(GeoAOI)
    allowed = _permitted_units(db, current_user)
    if allowed is not None or (current_user.role != "commander" and privacy_scope == "unit"):
        if allowed is None:
            allowed = {current_user.unit_name}
        asset_q = asset_q.filter(Asset.unit_name.in_(allowed))
        aoi_q = aoi_q.filter(GeoAOI.unit_name.in_(allowed))

    features: list[dict[str, Any]] = []
    for a in asset_q.all():
        features.append(
            {
                "type": "Feature",
                "id": f"asset-{a.id}",
                "geometry": {"type": "Point", "coordinates": [a.longitude, a.latitude]},
                "properties": {
                    "feature_kind": "asset",
                    "asset_id": a.id,
                    "code": a.code,
                    "name": a.name,
                    "asset_type": a.asset_type,
                    "status": a.status,
                    "unit_name": a.unit_name,
                    "heading": a.heading,
                    "speed_kmh": a.speed_kmh,
                },
            }
        )
    for r in aoi_q.all():
        features.append(
            {
                "type": "Feature",
                "id": f"aoi-{r.id}",
                "geometry": json.loads(r.geometry_json),
                "properties": {
                    "feature_kind": "aoi",
                    "aoi_id": r.id,
                    "name": r.name,
                    "aoi_type": r.aoi_type,
                    "unit_name": r.unit_name,
                    "area_sq_km": r.area_sq_km,
                },
            }
        )
    return {"type": "FeatureCollection", "features": features}


@router.post("/aois/{aoi_id}/analyze")
def analyze_aoi(
    aoi_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    aoi = db.query(GeoAOI).filter(GeoAOI.id == aoi_id).first()
    if not aoi:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="AOI not found")

    geom = json.loads(aoi.geometry_json)
    assets = db.query(Asset).all()
    inside = [a for a in assets if point_in_polygon(a.longitude, a.latitude, geom)]
    operational = sum(1 for a in inside if a.status == "operational")
    faulty = sum(1 for a in inside if a.status == "faulty")

    ml_result: dict[str, Any] = {
        "enabled": settings.GEOTWIN_ML_ENABLED,
        "status": "disabled_local_fallback",
    }
    if settings.GEOTWIN_ML_ENABLED and settings.GEOTWIN_API_URL:
        try:
            resp = httpx.post(
                f"{settings.GEOTWIN_API_URL.rstrip('/')}/api/analysis/preview",
                json={"geometry": geom, "name": aoi.name},
                timeout=3.0,
            )
            ml_result = {
                "enabled": True,
                "status": "ok" if resp.status_code == 200 else f"http_{resp.status_code}",
                "data": resp.json() if resp.status_code == 200 else None,
            }
        except Exception:
            ml_result = {"enabled": True, "status": "unavailable_fallback"}

    return {
        "aoi_id": aoi.id,
        "name": aoi.name,
        "area_sq_km": aoi.area_sq_km,
        "assets_inside": len(inside),
        "operational_inside": operational,
        "faulty_inside": faulty,
        "asset_codes": [a.code for a in inside],
        "ml_worker": ml_result,
    }
